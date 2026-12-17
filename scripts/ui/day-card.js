/**
 * Tarjeta de un día de la semana.
 *
 * Contiene:
 *   - Tipo de día (laborable, festivo, vacaciones...).
 *   - Los cuatro fichajes: entrada, salida a comer, regreso y salida.
 *   - Pausas además de la comida (inicio y fin), que no cuentan como trabajo.
 *   - Ajustes del día: horas a trabajar y duración de la comida.
 *   - Resultados: salida prevista, horas trabajadas, horas extra y avisos.
 *
 * La tarjeta se crea una vez por semana. Cuando cambian los datos solo se
 * actualizan los resultados (update), así no se pierde el foco al escribir.
 * No guarda nada: avisa de cada cambio válido con onChange.
 */
(function (App) {
    'use strict';

    const { createElement, setFieldError } = App.ui.dom;
    const { formatTime, formatDuration, formatDurationInput } = App.utils.time;
    const { formatWeekdayName, formatShortDate } = App.utils.date;
    const { DAY_TYPES, DAY_TYPE_INFO } = App.logic.week;
    const { MESSAGES } = App.logic.day;
    const { LIMITS, parseOptionalDuration, parseOptionalLunchMinutes } = App.logic.settings;

    const TIME_FIELDS = [
        { key: 'entry', label: 'Entrada' },
        { key: 'lunchStart', label: 'Salida a comer' },
        { key: 'lunchEnd', label: 'Regreso de comer' },
        { key: 'exit', label: 'Salida' },
    ];

    /** Estado del día que se muestra como etiqueta en la cabecera. */
    const STATES = Object.freeze({
        DAY_OFF: { kind: 'off' },
        CLOSED: { kind: 'closed', label: 'Cerrado' },
        IN_PROGRESS: { kind: 'progress', label: 'En curso' },
        ERROR: { kind: 'error', label: 'Revisar' },
        PENDING: { kind: 'pending', label: 'Pendiente' },
    });

    function capitalize(text) {
        return text.charAt(0).toUpperCase() + text.slice(1);
    }

    /** Campo de texto con etiqueta, mensaje de ayuda opcional y mensaje de error. */
    function createTextField(id, label, { inputMode, hint, short } = {}) {
        const input = createElement('input', {
            className: `field__input${short ? ' field__input--short' : ''}`,
            attrs: {
                id, type: 'text', inputmode: inputMode || 'decimal', autocomplete: 'off',
                'aria-describedby': `${id}-hint ${id}-error`,
            },
        });
        const error = createElement('p', { className: 'field__error', attrs: { id: `${id}-error` } });
        error.hidden = true;

        const element = createElement('div', { className: 'field' }, [
            createElement('label', { className: 'field__label field__label--small', text: label, attrs: { for: id } }),
            input,
            hint ? createElement('p', { className: 'field__hint', text: hint, attrs: { id: `${id}-hint` } }) : null,
            error,
        ]);

        return { element, input, error };
    }

    function createTypeSelect(id) {
        const select = createElement('select', { className: 'field__input', attrs: { id } });
        Object.entries(DAY_TYPE_INFO).forEach(([value, info]) => {
            select.appendChild(createElement('option', { text: info.label, attrs: { value } }));
        });
        return select;
    }

    /** Fila de resultado: término y valor. */
    function createResultRow(term) {
        const value = createElement('dd', { className: 'day-card__result-value' });
        const element = createElement('div', { className: 'day-card__result' }, [
            createElement('dt', { className: 'day-card__result-term', text: term }),
            value,
        ]);
        return { element, value };
    }

    function getState(dayCalc) {
        if (dayCalc.isDayOff) return STATES.DAY_OFF;
        if (dayCalc.isClosed) return STATES.CLOSED;
        if (dayCalc.result.errors.length > 0) return STATES.ERROR;
        if (dayCalc.result.expectedExit !== null) return STATES.IN_PROGRESS;
        return STATES.PENDING;
    }

    /** Texto de la comida: "14:30 – 15:15 (45min)" indicando qué horas son previstas. */
    function describeLunch(lunch) {
        const start = formatTime(lunch.start) + (lunch.isStartPlanned ? '*' : '');
        const end = formatTime(lunch.end) + (lunch.isEndPlanned ? '*' : '');
        return `${start} – ${end} (${formatDuration(lunch.duration)})`;
    }

    /**
     * Crea la tarjeta de un día.
     *
     * @param {Object} options
     * @param {number} options.index - 0 = lunes … 4 = viernes.
     * @param {Date} options.date - Fecha del día.
     * @param {boolean} options.isToday
     * @param {Object} options.day - Datos guardados del día (ver week.createEmptyDay).
     * @param {(index: number, changes: Object) => void} options.onChange - Cambio válido en un campo.
     * @returns {{element: HTMLElement, update: (dayCalc: Object, settings: Object, day: Object) => void}}
     */
    function createDayCard({ index, date, isToday, day, onChange }) {
        const idPrefix = `day-${index}`;
        const notify = (changes) => onChange(index, changes);

        // ---- Cabecera ----
        const stateBadge = createElement('span', { className: 'badge' });
        const header = createElement('header', { className: 'day-card__header' }, [
            createElement('h3', { className: 'day-card__title' }, [
                createElement('span', { text: capitalize(formatWeekdayName(date)) }),
                createElement('span', { className: 'day-card__date', text: formatShortDate(date) }),
            ]),
            isToday ? createElement('span', { className: 'badge badge--today', text: 'Hoy' }) : null,
            stateBadge,
        ]);

        // ---- Tipo de día ----
        const typeSelect = createTypeSelect(`${idPrefix}-type`);
        typeSelect.value = day.dayType;

        const absence = createTextField(`${idPrefix}-absence`, 'Horas de ausencia', {
            hint: 'Se restan del objetivo semanal.', short: true,
        });
        absence.input.value = Number.isFinite(day.absenceMinutes) ? formatDurationInput(day.absenceMinutes) : '';

        const typeRow = createElement('div', { className: 'day-card__type' }, [
            createElement('div', { className: 'field' }, [
                createElement('label', {
                    className: 'field__label field__label--small', text: 'Tipo de día', attrs: { for: typeSelect.id },
                }),
                typeSelect,
            ]),
            absence.element,
        ]);

        // ---- Fichajes ----
        const timeInputs = {};
        const timesGrid = createElement('div', { className: 'day-card__times' }, TIME_FIELDS.map(({ key, label }) => {
            const id = `${idPrefix}-${key}`;
            const input = createElement('input', { className: 'field__input', attrs: { id, type: 'time' } });
            input.value = day[key];
            timeInputs[key] = input;

            return createElement('div', { className: 'field' }, [
                createElement('label', { className: 'field__label field__label--small', text: label, attrs: { for: id } }),
                input,
            ]);
        }));

        // ---- Pausas ----
        let breaks = (day.breaks || []).map((item) => ({ ...item }));
        const breaksList = createElement('div', { className: 'day-card__breaks-list' });
        const addBreakButton = createElement('button', {
            className: 'link-button', text: '+ Añadir pausa', attrs: { type: 'button' },
        });
        const breaksSection = createElement('div', { className: 'day-card__breaks' }, [breaksList, addBreakButton]);

        const notifyBreaks = () => notify({ breaks: breaks.map((item) => ({ ...item })) });

        /** Dibuja las filas de pausas (solo al añadir o quitar, no al escribir, para no perder el foco). */
        function renderBreaks() {
            breaksList.replaceChildren(...breaks.map((item, breakIndex) => {
                const number = breakIndex + 1;
                const timeField = (part, label) => {
                    const id = `${idPrefix}-break-${breakIndex}-${part}`;
                    const input = createElement('input', { className: 'field__input', attrs: { id, type: 'time' } });
                    input.value = item[part];
                    input.addEventListener('input', () => {
                        breaks[breakIndex][part] = input.value;
                        notifyBreaks();
                    });
                    return createElement('div', { className: 'field' }, [
                        createElement('label', { className: 'field__label field__label--small', text: label, attrs: { for: id } }),
                        input,
                    ]);
                };

                const removeButton = createElement('button', {
                    className: 'button button--ghost day-card__break-remove',
                    text: 'Quitar',
                    attrs: { type: 'button', 'aria-label': `Quitar la pausa ${number}` },
                });
                removeButton.addEventListener('click', () => {
                    breaks = breaks.filter((_, i) => i !== breakIndex);
                    renderBreaks();
                    notifyBreaks();
                    addBreakButton.focus();
                });

                return createElement('fieldset', { className: 'fieldset day-card__break' }, [
                    createElement('legend', { className: 'field__label field__label--small', text: `Pausa ${number}` }),
                    createElement('div', { className: 'day-card__break-row' }, [
                        timeField('start', 'Inicio'),
                        timeField('end', 'Fin'),
                        removeButton,
                    ]),
                ]);
            }));
            breaksList.hidden = breaks.length === 0;
        }

        addBreakButton.addEventListener('click', () => {
            breaks.push({ start: '', end: '' });
            renderBreaks();
            notifyBreaks();
            const inputs = breaksList.querySelectorAll('input');
            inputs[inputs.length - 2].focus();
        });

        renderBreaks();

        // ---- Ajustes del día ----
        const target = createTextField(`${idPrefix}-target`, 'Horas a trabajar este día', {
            hint: 'Vacío: se calculan solas.', short: true,
        });
        target.input.value = Number.isFinite(day.targetOverrideMinutes)
            ? formatDurationInput(day.targetOverrideMinutes) : '';

        const lunch = createTextField(`${idPrefix}-lunch`, 'Comida (minutos)', {
            inputMode: 'numeric', hint: 'Vacío: la de la configuración.', short: true,
        });
        lunch.input.value = Number.isFinite(day.lunchMinutes) ? String(day.lunchMinutes) : '';

        const settingsDetails = createElement('details', { className: 'day-card__settings' }, [
            createElement('summary', { text: 'Ajustes de este día' }),
            createElement('div', { className: 'day-card__settings-body' }, [target.element, lunch.element]),
        ]);

        // ---- Resultados ----
        const rows = {
            target: createResultRow('Horas del día'),
            latestLunch: createResultRow('Salir a comer antes de'),
            lunch: createResultRow('Comida'),
            breaks: createResultRow('Pausas'),
            expectedExit: createResultRow('Salida prevista'),
            worked: createResultRow('Trabajado'),
            extra: createResultRow('Horas extra'),
        };
        const results = createElement('dl', { className: 'day-card__results' },
            Object.values(rows).map((row) => row.element));
        const note = createElement('p', { className: 'field__hint day-card__note' });
        const messages = createElement('ul', { className: 'day-card__messages', attrs: { 'aria-live': 'polite' } });

        const workSection = createElement('div', { className: 'day-card__work' }, [timesGrid, breaksSection, settingsDetails]);
        const offMessage = createElement('p', { className: 'day-card__off text-muted' });

        const element = createElement('article', {
            className: `card day-card${isToday ? ' day-card--today' : ''}`,
            attrs: { 'aria-labelledby': `${idPrefix}-title` },
        }, [
            header,
            createElement('div', { className: 'day-card__body' }, [
                createElement('div', { className: 'day-card__inputs' }, [typeRow, workSection, offMessage]),
                createElement('div', { className: 'day-card__output' }, [results, note, messages]),
            ]),
        ]);
        header.querySelector('h3').id = `${idPrefix}-title`;

        // ---- Eventos ----

        /** Muestra u oculta las partes que dependen del tipo de día. */
        function applyDayType(dayType) {
            const isDayOff = DAY_TYPE_INFO[dayType].isDayOff;
            absence.element.hidden = dayType !== DAY_TYPES.CUSTOM;
            workSection.hidden = isDayOff;
            results.hidden = isDayOff;
            offMessage.hidden = !isDayOff;
            offMessage.textContent = isDayOff ? `${DAY_TYPE_INFO[dayType].label}: no se trabaja.` : '';
        }

        typeSelect.addEventListener('change', () => {
            applyDayType(typeSelect.value);
            notify({ dayType: typeSelect.value });
        });

        Object.entries(timeInputs).forEach(([key, input]) => {
            input.addEventListener('input', () => notify({ [key]: input.value }));
        });

        /** Enlaza un campo de texto opcional con su validación. */
        function bindOptionalField(field, parse, dataKey) {
            field.input.addEventListener('input', () => {
                const { minutes, error } = parse(field.input.value);
                setFieldError(field.input, field.error, error);
                if (!error) notify({ [dataKey]: minutes });
            });
        }

        bindOptionalField(absence, (value) => parseOptionalDuration(value, LIMITS.dailyMaxMinutes), 'absenceMinutes');
        bindOptionalField(target, (value) => parseOptionalDuration(value, LIMITS.dailyMaxMinutes), 'targetOverrideMinutes');
        bindOptionalField(lunch, parseOptionalLunchMinutes, 'lunchMinutes');

        applyDayType(day.dayType);

        // ---- Actualización de resultados ----

        function showRow(row, text, kind) {
            row.element.hidden = text === null;
            row.value.textContent = text || '';
            if (kind) row.value.dataset.kind = kind;
            else row.value.removeAttribute('data-kind');
        }

        // Avisos que se muestran ahora. La lista es una zona "aria-live": solo se
        // reconstruye si los avisos cambian, para que el lector de pantalla no
        // los repita cada vez que se escribe en cualquier campo de la semana.
        let shownMessagesKey = null;

        function renderMessages(result) {
            const items = [
                ...result.errors.map((code) => ({ code, kind: 'error' })),
                ...result.warnings.map((code) => ({ code, kind: 'warning' })),
            ];
            messages.hidden = items.length === 0;

            const key = items.map(({ code, kind }) => `${kind}:${code}`).join('|');
            if (key === shownMessagesKey) return;
            shownMessagesKey = key;

            messages.replaceChildren(...items.map(({ code, kind }) =>
                createElement('li', { className: `day-card__message day-card__message--${kind}`, text: MESSAGES[code] })));
        }

        /**
         * Actualiza los resultados con el cálculo de la semana.
         * @param {Object} dayCalc - Elemento de calculateWeek(...).days.
         * @param {Object} settings - Configuración actual.
         * @param {Object} currentDay - Datos guardados del día.
         */
        function update(dayCalc, settings, currentDay) {
            const state = getState(dayCalc);
            stateBadge.textContent = state.label || dayCalc.label;
            stateBadge.className = `badge badge--${state.kind}`;
            element.dataset.state = state.kind;

            lunch.input.placeholder = String(settings.defaultLunchMinutes);
            target.input.placeholder = formatDurationInput(dayCalc.targetMinutes);

            if (dayCalc.isDayOff) {
                messages.hidden = true;
                note.hidden = true;
                return;
            }

            const { result } = dayCalc;
            const hasEntry = result.expectedExit !== null;
            const isFixed = Number.isFinite(currentDay.targetOverrideMinutes);

            showRow(rows.target, formatDuration(dayCalc.targetMinutes) + (isFixed ? ' (fijadas a mano)' : ''));
            showRow(rows.latestLunch, result.latestLunchStart !== null ? formatTime(result.latestLunchStart) : null);

            if (result.lunch) showRow(rows.lunch, describeLunch(result.lunch));
            else showRow(rows.lunch, hasEntry || !result.lunchRequired ? 'No obligatoria' : null);

            let breaksText = null;
            if (result.breakMinutes > 0) breaksText = formatDuration(result.breakMinutes);
            if (result.hasOpenBreak) breaksText = breaksText ? `${breaksText} + una en curso` : 'Una en curso';
            showRow(rows.breaks, breaksText);

            showRow(rows.expectedExit, hasEntry ? formatTime(result.expectedExit) : null);
            showRow(rows.worked, result.workedMinutes !== null ? formatDuration(result.workedMinutes) : null);

            const extra = dayCalc.extraMinutes;
            const extraKind = extra > 0 ? 'positive' : extra < 0 ? 'negative' : null;
            showRow(rows.extra, extra !== null ? formatDuration(extra, { showSign: true }) : null, extraKind);

            const hasPlannedLunch = result.lunch && (result.lunch.isStartPlanned || result.lunch.isEndPlanned);
            if (!hasEntry && result.errors.length === 0) {
                note.textContent = 'Ficha la entrada para calcular la hora de salida.';
            } else {
                note.textContent = hasPlannedLunch ? '* Hora prevista: todavía no la has fichado.' : '';
            }
            note.hidden = note.textContent === '';

            renderMessages(result);
        }

        return { element, update };
    }

    App.ui.dayCard = {
        createDayCard,
    };
})(window.App);
