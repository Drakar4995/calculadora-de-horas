/**
 * Barra "Hoy" con el fichaje rápido.
 *
 * Un solo botón que muestra el siguiente fichaje del día de hoy
 * (entrada → salida a comer → regreso → salida), un botón secundario para
 * fichar la salida sin comer cuando la comida no es obligatoria, y
 * "Deshacer" para el último fichaje hecho desde aquí.
 *
 * No guarda nada: avisa con onPunch / onUndo y main.js decide.
 */
(function (App) {
    'use strict';

    const { createElement } = App.ui.dom;
    const { formatTime, formatDuration, parseTime } = App.utils.time;
    const { formatWeekdayName, formatShortDate } = App.utils.date;
    const { PUNCHES, ORDER, LABELS, getNextPunch, getOpenBreakIndex, canStartBreak, canSkipLunch } = App.logic.punch;

    function capitalize(text) {
        return text.charAt(0).toUpperCase() + text.slice(1);
    }

    /**
     * Prepara la barra dentro de un contenedor.
     * @param {Object} options
     * @param {HTMLElement} options.container
     * @param {(key: string) => void} options.onPunch - Fichar ahora el campo indicado.
     * @param {() => void} options.onUndo - Deshacer el último fichaje rápido.
     */
    function init({ container, onPunch, onUndo }) {
        const title = createElement('h2', { className: 'punch__title', attrs: { id: 'punch-title' } });
        const times = createElement('p', { className: 'punch__times text-muted' });
        const message = createElement('p', { className: 'punch__message' });

        const primary = createElement('button', {
            className: 'button button--primary punch__primary', attrs: { type: 'button' },
        });
        const skipLunch = createElement('button', {
            className: 'button button--ghost', text: 'Fichar salida (sin comer)', attrs: { type: 'button' },
        });
        const startBreak = createElement('button', {
            className: 'button button--ghost', text: LABELS[PUNCHES.BREAK_START].action, attrs: { type: 'button' },
        });
        const undo = createElement('button', { className: 'link-button punch__undo', attrs: { type: 'button' } });

        container.replaceChildren(
            createElement('div', { className: 'punch__info' }, [title, times, message]),
            createElement('div', { className: 'punch__actions' }, [primary, skipLunch, startBreak, undo])
        );

        let nextKey = null;
        primary.addEventListener('click', () => { if (nextKey) onPunch(nextKey); });
        skipLunch.addEventListener('click', () => onPunch(PUNCHES.EXIT));
        startBreak.addEventListener('click', () => onPunch(PUNCHES.BREAK_START));
        undo.addEventListener('click', () => onUndo());

        const timeText = (value) => formatTime(parseTime(value));

        /** Texto con lo ya fichado: "Entrada 08:00 · Pausa 11:00–11:15 · Salida a comer 14:00". */
        function describePunches(day) {
            const items = ORDER
                .filter((key) => parseTime(day[key]) !== null)
                .map((key) => ({ at: parseTime(day[key]), text: `${LABELS[key].done} ${timeText(day[key])}` }));

            (day.breaks || []).filter((item) => parseTime(item.start) !== null).forEach((item) => {
                const text = parseTime(item.end) !== null
                    ? `Pausa ${timeText(item.start)}–${timeText(item.end)}`
                    : `Pausa desde ${timeText(item.start)}`;
                items.push({ at: parseTime(item.start), text });
            });

            return items.sort((a, b) => a.at - b.at).map((item) => item.text).join(' · ');
        }

        function hideActions() {
            nextKey = null;
            primary.hidden = true;
            skipLunch.hidden = true;
            startBreak.hidden = true;
        }

        /**
         * Actualiza la barra.
         * @param {Object} data
         * @param {Date} data.date - Hoy.
         * @param {Object|null} data.day - Datos de hoy (null en fin de semana).
         * @param {Object|null} data.dayCalc - Cálculo de hoy (de calculateWeek).
         * @param {{key: string, time: string}|null} data.undo - Último fichaje que se puede deshacer.
         */
        function update({ date, day, dayCalc, undo: lastPunch }) {
            title.textContent = `Hoy · ${capitalize(formatWeekdayName(date))} ${formatShortDate(date)}`;
            message.hidden = false;

            undo.hidden = !lastPunch;
            if (lastPunch) undo.textContent = `Deshacer ${LABELS[lastPunch.key].noun} (${lastPunch.time})`;

            if (!day) {
                hideActions();
                times.hidden = true;
                message.textContent = 'Hoy no es laborable: no hay que fichar.';
                return;
            }
            if (dayCalc.isDayOff) {
                hideActions();
                times.hidden = true;
                message.textContent = `${dayCalc.label}: no hay que fichar.`;
                return;
            }

            const punched = describePunches(day);
            times.textContent = punched;
            times.hidden = punched === '';

            nextKey = getNextPunch(day);
            const { result } = dayCalc;

            if (nextKey === null) {
                hideActions();
                message.textContent = result.workedMinutes !== null
                    ? `Día fichado. Trabajado: ${formatDuration(result.workedMinutes)}.`
                    : 'Día fichado. Revisa las horas en la tarjeta del día.';
                return;
            }

            primary.hidden = false;
            primary.textContent = LABELS[nextKey].action;
            skipLunch.hidden = !canSkipLunch(day, result.lunchRequired);
            startBreak.hidden = !canStartBreak(day);

            if (nextKey === PUNCHES.BREAK_END) {
                const openBreak = day.breaks[getOpenBreakIndex(day)];
                message.textContent = `En pausa desde las ${timeText(openBreak.start)}.`;
                return;
            }

            const hasExpectedExit = nextKey !== PUNCHES.ENTRY && result.expectedExit !== null;
            message.textContent = hasExpectedExit ? `Salida prevista: ${formatTime(result.expectedExit)}` : '';
            message.hidden = message.textContent === '';
        }

        return { update };
    }

    App.ui.punchBar = {
        init,
    };
})(window.App);
