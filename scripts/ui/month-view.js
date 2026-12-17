/**
 * Vista mensual (solo consulta).
 *
 * Muestra el resultado de logic/month.js:
 *   - Navegación entre meses.
 *   - Resumen del mes: objetivo, trabajado, pendiente y saldo.
 *   - Ausencias del mes.
 *   - Desglose por semanas (cada semana lleva a su vista semanal).
 *   - Lista de días.
 *
 * No calcula ni guarda nada: main.js le pasa el mes ya calculado.
 */
(function (App) {
    'use strict';

    const { createElement } = App.ui.dom;
    const { formatDuration, formatTime, parseTime } = App.utils.time;
    const { addDays, formatMonthYear, formatShortDate, isSameDay } = App.utils.date;

    const EMPTY = '—';

    function capitalize(text) {
        return text.charAt(0).toUpperCase() + text.slice(1);
    }

    function signedKind(minutes) {
        if (!Number.isFinite(minutes) || minutes === 0) return null;
        return minutes > 0 ? 'positive' : 'negative';
    }

    function plural(count, singular, pluralText) {
        return `${count} ${count === 1 ? singular : pluralText}`;
    }

    /** Hora fichada ("08:00") o, si falta, el texto indicado (un guion por defecto). */
    function timeOrEmpty(value, missing = EMPTY) {
        const minutes = parseTime(value);
        return minutes === null ? missing : formatTime(minutes);
    }

    function createStat(label) {
        const value = createElement('p', { className: 'stat__value' });
        const detail = createElement('p', { className: 'stat__detail' });
        const labelElement = createElement('p', { className: 'stat__label', text: label });
        const element = createElement('div', { className: 'stat' }, [labelElement, value, detail]);
        return { element, value, detail, label: labelElement };
    }

    function setValue(element, text, kind) {
        element.textContent = text;
        if (kind) element.dataset.kind = kind;
        else element.removeAttribute('data-kind');
    }

    /** Tabla con desplazamiento horizontal propio si no cabe (móvil). */
    function createTable(captionText, headers, extraClass) {
        const captionId = `table-${Math.random().toString(36).slice(2, 8)}`;
        const body = createElement('tbody');
        const table = createElement('table', { className: `table ${extraClass || ''}`.trim() }, [
            createElement('caption', { className: 'visually-hidden', text: captionText, attrs: { id: captionId } }),
            createElement('thead', null, [
                createElement('tr', null, headers.map(({ text, numeric }) => createElement('th', {
                    className: numeric ? 'table__numeric' : '', text, attrs: { scope: 'col' },
                }))),
            ]),
            body,
        ]);
        // tabindex="0" permite desplazar la tabla con el teclado cuando no cabe.
        const wrapper = createElement('div', {
            className: 'table-scroll', attrs: { role: 'region', 'aria-labelledby': captionId, tabindex: '0' },
        }, [table]);
        return { element: wrapper, body };
    }

    function cell(text, { numeric, kind, header } = {}) {
        const element = createElement(header ? 'th' : 'td', {
            className: numeric ? 'table__numeric' : '',
            text,
            attrs: header ? { scope: 'row' } : undefined,
        });
        if (kind) element.dataset.kind = kind;
        return element;
    }

    function createNavigation(onNavigate) {
        const title = createElement('h2', { className: 'week-nav__title' });
        const subtitle = createElement('p', { className: 'week-nav__subtitle text-muted', text: 'Mes actual' });

        const navButton = (text, label, offset, extraClass) => {
            const button = createElement('button', {
                className: `button button--ghost ${extraClass || ''}`.trim(),
                text,
                attrs: { type: 'button', 'aria-label': label },
            });
            button.addEventListener('click', () => onNavigate(offset));
            return button;
        };

        const currentButton = navButton('Mes actual', 'Ir al mes actual', 0);
        const element = createElement('nav', { className: 'week-nav', attrs: { 'aria-label': 'Cambiar de mes' } }, [
            navButton('◀', 'Mes anterior', -1, 'week-nav__arrow'),
            createElement('div', { className: 'week-nav__center' }, [title, subtitle, currentButton]),
            navButton('▶', 'Mes siguiente', 1, 'week-nav__arrow'),
        ]);

        function update(year, monthIndex, today) {
            const isCurrent = today.getFullYear() === year && today.getMonth() === monthIndex;
            title.textContent = capitalize(formatMonthYear(year, monthIndex));
            subtitle.hidden = !isCurrent;
            currentButton.hidden = isCurrent;
        }

        return { element, update };
    }

    function createSummary() {
        const stats = {
            target: createStat('Objetivo'),
            worked: createStat('Trabajado'),
            remaining: createStat('Pendiente'),
            balance: createStat('Saldo'),
        };
        const progress = createElement('progress', {
            className: 'week-summary__progress', attrs: { max: '1', value: '0', 'aria-label': 'Progreso del mes' },
        });
        const element = createElement('section', {
            className: 'card week-summary', attrs: { 'aria-labelledby': 'month-summary-title' },
        }, [
            createElement('h2', { className: 'card__title', text: 'Resumen del mes', attrs: { id: 'month-summary-title' } }),
            createElement('div', { className: 'week-summary__stats' }, Object.values(stats).map((stat) => stat.element)),
            progress,
        ]);

        function update(month) {
            setValue(stats.target.value, formatDuration(month.targetMinutes));
            stats.target.detail.textContent = plural(month.workingDays, 'día laborable', 'días laborables');

            setValue(stats.worked.value, formatDuration(month.workedMinutes));
            stats.worked.detail.textContent = `${month.closedDays} de ${plural(month.workingDays, 'día cerrado', 'días cerrados')}`;

            setValue(stats.remaining.value, formatDuration(month.remainingMinutes));
            stats.remaining.detail.textContent = month.isComplete ? 'Mes completo' : 'Hasta el objetivo';

            stats.balance.label.textContent = month.isComplete ? 'Horas extra' : 'Saldo';
            setValue(stats.balance.value, formatDuration(month.balanceMinutes, { showSign: true }),
                signedKind(month.balanceMinutes) || 'neutral');
            stats.balance.detail.textContent = month.isComplete ? 'Sobre el objetivo del mes' : 'De los días cerrados';

            const ratio = month.targetMinutes > 0 ? month.workedMinutes / month.targetMinutes : 1;
            progress.value = Math.min(1, ratio);
            progress.textContent = `${Math.round(ratio * 100)} %`;
        }

        return { element, update };
    }

    function createAbsences() {
        const list = createElement('dl', { className: 'absences' });
        const empty = createElement('p', { className: 'text-muted', text: 'Sin ausencias este mes.' });
        const element = createElement('section', {
            className: 'card', attrs: { 'aria-labelledby': 'month-absences-title' },
        }, [
            createElement('h2', { className: 'card__title', text: 'Ausencias', attrs: { id: 'month-absences-title' } }),
            list,
            empty,
        ]);

        function update({ absences }) {
            const items = [
                ['Festivos', absences.holidayDays],
                ['Vacaciones', absences.vacationDays],
                ['Medios días de vacaciones', absences.halfVacationDays],
                ['Otras ausencias', absences.customDays],
            ].filter(([, count]) => count > 0);

            const hasAbsences = items.length > 0;
            list.hidden = !hasAbsences;
            empty.hidden = hasAbsences;
            if (!hasAbsences) return;

            items.push(['Horas descontadas', null]);
            list.replaceChildren(...items.map(([term, count]) => createElement('div', { className: 'absences__item' }, [
                createElement('dt', { className: 'stat__label', text: term }),
                createElement('dd', {
                    className: 'absences__value',
                    text: count === null ? formatDuration(absences.totalMinutes) : plural(count, 'día', 'días'),
                }),
            ])));
        }

        return { element, update };
    }

    function createWeeksTable(onOpenWeek) {
        const table = createTable('Desglose por semanas', [
            { text: 'Semana' }, { text: 'Objetivo', numeric: true }, { text: 'Trabajado', numeric: true },
            { text: 'Saldo', numeric: true },
        ], 'table--weeks');
        const element = createElement('section', {
            className: 'card', attrs: { 'aria-labelledby': 'month-weeks-title' },
        }, [
            createElement('h2', { className: 'card__title', text: 'Semanas', attrs: { id: 'month-weeks-title' } }),
            table.element,
            createElement('p', {
                className: 'field__hint',
                text: 'De las semanas que caen entre dos meses solo cuentan los días de este mes.',
            }),
        ]);

        function update({ weeks, monthIndex }) {
            table.body.replaceChildren(...weeks.map((week) => {
                const daysInMonth = [0, 1, 2, 3, 4].map((index) => addDays(week.monday, index))
                    .filter((date) => date.getMonth() === monthIndex);
                const range = `${formatShortDate(daysInMonth[0])} – ${formatShortDate(daysInMonth[daysInMonth.length - 1])}`;

                const link = createElement('button', {
                    className: 'link-button',
                    text: range,
                    attrs: { type: 'button', 'aria-label': `Ver la semana del ${range}` },
                });
                link.addEventListener('click', () => onOpenWeek(week.weekKey));

                // Debajo de la semana: si está completa y, si está partida, cuántos días son de este mes.
                const note = [week.isComplete ? 'Completa' : 'En curso'];
                if (!week.isWhole) note.push(plural(week.dayCount, 'día', 'días'));
                const weekCell = createElement('th', { attrs: { scope: 'row' } }, [
                    link,
                    createElement('span', { className: 'table__note', text: note.join(' · ') }),
                ]);

                return createElement('tr', null, [
                    weekCell,
                    cell(formatDuration(week.targetMinutes), { numeric: true }),
                    cell(formatDuration(week.workedMinutes), { numeric: true }),
                    cell(formatDuration(week.balanceMinutes, { showSign: true }),
                        { numeric: true, kind: signedKind(week.balanceMinutes) }),
                ]);
            }));
        }

        return { element, update };
    }

    function createDaysTable() {
        const table = createTable('Lista de días', [
            { text: 'Día' }, { text: 'Tipo' }, { text: 'Entrada' }, { text: 'Comida' },
            { text: 'Pausas', numeric: true }, { text: 'Salida' },
            { text: 'Trabajado', numeric: true }, { text: 'Extra', numeric: true },
        ]);
        const element = createElement('section', {
            className: 'card', attrs: { 'aria-labelledby': 'month-days-title' },
        }, [
            createElement('h2', { className: 'card__title', text: 'Días', attrs: { id: 'month-days-title' } }),
            table.element,
        ]);

        function update({ days }, today) {
            table.body.replaceChildren(...days.map((day) => {
                const weekday = day.date.toLocaleDateString('es-ES', { weekday: 'short' }).replace('.', '');
                const lunch = day.lunchStart || day.lunchEnd
                    ? `${timeOrEmpty(day.lunchStart, '…')}–${timeOrEmpty(day.lunchEnd, '…')}` : EMPTY;

                let worked = EMPTY;
                if (day.workedMinutes !== null) worked = formatDuration(day.workedMinutes);
                else if (day.hasErrors) worked = 'Revisar';

                const row = createElement('tr', {
                    className: [
                        isSameDay(day.date, today) ? 'table__row--today' : '',
                        day.isDayOff ? 'table__row--off' : '',
                    ].join(' ').trim(),
                }, [
                    cell(`${capitalize(weekday)} ${day.date.getDate()}`, { header: true }),
                    cell(day.label),
                    cell(day.isDayOff ? EMPTY : timeOrEmpty(day.entry)),
                    cell(day.isDayOff ? EMPTY : lunch),
                    cell(day.breakMinutes > 0 ? formatDuration(day.breakMinutes) : EMPTY, { numeric: true }),
                    cell(day.isDayOff ? EMPTY : timeOrEmpty(day.exit)),
                    cell(worked, { numeric: true, kind: day.hasErrors && day.workedMinutes === null ? 'negative' : null }),
                    cell(day.extraMinutes === null ? EMPTY : formatDuration(day.extraMinutes, { showSign: true }),
                        { numeric: true, kind: signedKind(day.extraMinutes) }),
                ]);
                if (isSameDay(day.date, today)) row.setAttribute('aria-current', 'date');
                return row;
            }));
        }

        return { element, update };
    }

    /**
     * Prepara la vista mensual dentro de un contenedor.
     *
     * @param {Object} options
     * @param {HTMLElement} options.container
     * @param {(offset: number) => void} options.onNavigate - -1 anterior, 0 actual, 1 siguiente.
     * @param {(weekKey: string) => void} options.onOpenWeek - Abre una semana en la vista semanal.
     */
    function init({ container, onNavigate, onOpenWeek }) {
        const navigation = createNavigation(onNavigate);
        const summary = createSummary();
        const absences = createAbsences();
        const weeksTable = createWeeksTable(onOpenWeek);
        const daysTable = createDaysTable();

        container.replaceChildren(
            navigation.element, summary.element, absences.element, weeksTable.element, daysTable.element
        );

        /**
         * Muestra un mes ya calculado.
         * @param {Object} month - Resultado de logic/month.calculateMonth.
         * @param {Date} today
         */
        function show(month, today) {
            navigation.update(month.year, month.monthIndex, today);
            summary.update(month);
            absences.update(month);
            weeksTable.update(month);
            daysTable.update(month, today);
        }

        return { show };
    }

    App.ui.monthView = {
        init,
    };
})(window.App);
