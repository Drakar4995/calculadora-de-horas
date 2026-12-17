/**
 * Resumen de la semana: objetivo, horas trabajadas, horas pendientes y
 * horas extra, con una barra de progreso.
 *
 * También permite cambiar el objetivo semanal solo para esta semana
 * (por ejemplo, 35h en vez de 40h). Vacío = el de la configuración.
 */
(function (App) {
    'use strict';

    const { createElement, setFieldError } = App.ui.dom;
    const { formatDuration, formatDurationInput } = App.utils.time;
    const { LIMITS, parseOptionalDuration } = App.logic.settings;

    const TARGET_INPUT_ID = 'week-target';

    function createStat(label) {
        const value = createElement('p', { className: 'stat__value' });
        const detail = createElement('p', { className: 'stat__detail' });
        const element = createElement('div', { className: 'stat' }, [
            createElement('p', { className: 'stat__label', text: label }),
            value,
            detail,
        ]);
        return { element, value, detail, label: element.firstChild };
    }

    /**
     * Crea el resumen semanal.
     * @param {Object} options
     * @param {(minutes: number|null) => void} options.onTargetChange - Nuevo objetivo propio válido.
     * @returns {{element: HTMLElement, setTargetValue: Function, update: Function}}
     */
    function createWeekSummary({ onTargetChange }) {
        const stats = {
            target: createStat('Objetivo'),
            worked: createStat('Trabajado'),
            remaining: createStat('Pendiente'),
            extra: createStat('Saldo'),
        };

        const progress = createElement('progress', {
            className: 'week-summary__progress', attrs: { max: '1', value: '0', 'aria-label': 'Progreso de la semana' },
        });

        const targetInput = createElement('input', {
            className: 'field__input field__input--short',
            attrs: {
                id: TARGET_INPUT_ID, type: 'text', inputmode: 'decimal', autocomplete: 'off',
                'aria-describedby': `${TARGET_INPUT_ID}-hint ${TARGET_INPUT_ID}-error`,
            },
        });
        const targetHint = createElement('p', { className: 'field__hint', attrs: { id: `${TARGET_INPUT_ID}-hint` } });
        const targetError = createElement('p', { className: 'field__error', attrs: { id: `${TARGET_INPUT_ID}-error` } });
        targetError.hidden = true;

        const targetField = createElement('div', { className: 'field week-summary__target' }, [
            createElement('label', {
                className: 'field__label field__label--small',
                text: 'Objetivo de esta semana',
                attrs: { for: TARGET_INPUT_ID },
            }),
            targetInput,
            targetHint,
            targetError,
        ]);

        const element = createElement('section', {
            className: 'card week-summary', attrs: { 'aria-labelledby': 'week-summary-title' },
        }, [
            createElement('h2', { className: 'card__title', text: 'Resumen de la semana', attrs: { id: 'week-summary-title' } }),
            createElement('div', { className: 'week-summary__stats' }, Object.values(stats).map((stat) => stat.element)),
            progress,
            targetField,
        ]);

        targetInput.addEventListener('input', () => {
            const { minutes, error } = parseOptionalDuration(targetInput.value, LIMITS.weeklyMaxMinutes);
            setFieldError(targetInput, targetError, error);
            if (!error) onTargetChange(minutes);
        });

        /** Rellena el campo del objetivo propio (al cambiar de semana). */
        function setTargetValue(targetOverrideMinutes) {
            targetInput.value = Number.isFinite(targetOverrideMinutes) ? formatDurationInput(targetOverrideMinutes) : '';
            setFieldError(targetInput, targetError, null);
        }

        /**
         * Actualiza las cifras.
         * @param {Object} weekCalc - Resultado de calculateWeek.
         * @param {Object} settings - Configuración actual.
         */
        function update(weekCalc, settings) {
            stats.target.value.textContent = formatDuration(weekCalc.targetMinutes);
            stats.target.detail.textContent = weekCalc.absenceMinutes > 0
                ? `${formatDuration(weekCalc.baseTargetMinutes)} − ${formatDuration(weekCalc.absenceMinutes)} de ausencias`
                : (weekCalc.hasTargetOverride ? 'Propio de esta semana' : 'De la configuración');

            stats.worked.value.textContent = formatDuration(weekCalc.workedMinutes);
            const closedCount = weekCalc.days.filter((day) => day.isClosed).length;
            stats.worked.detail.textContent = `${closedCount} ${closedCount === 1 ? 'día cerrado' : 'días cerrados'}`;

            stats.remaining.value.textContent = formatDuration(weekCalc.remainingMinutes);
            stats.remaining.detail.textContent = weekCalc.isComplete ? 'Semana completa' : 'Hasta el objetivo';

            // Con la semana completa se muestran las horas extra; antes, el saldo de los días cerrados.
            const extra = weekCalc.isComplete ? weekCalc.extraMinutes : weekCalc.balanceMinutes;
            stats.extra.label.textContent = weekCalc.isComplete ? 'Horas extra' : 'Saldo';
            stats.extra.value.textContent = formatDuration(extra, { showSign: true });
            stats.extra.value.dataset.kind = extra > 0 ? 'positive' : extra < 0 ? 'negative' : 'neutral';
            stats.extra.detail.textContent = weekCalc.isComplete ? 'Sobre el objetivo semanal' : 'De los días cerrados';

            const ratio = weekCalc.targetMinutes > 0 ? weekCalc.workedMinutes / weekCalc.targetMinutes : 1;
            progress.value = Math.min(1, ratio);
            progress.textContent = `${Math.round(ratio * 100)} %`;

            targetInput.placeholder = formatDurationInput(settings.weeklyTargetMinutes);
            targetHint.textContent = `Vacío: el de la configuración (${formatDuration(settings.weeklyTargetMinutes)}).`;
        }

        return { element, setTargetValue, update };
    }

    App.ui.weekSummary = {
        createWeekSummary,
    };
})(window.App);
