/**
 * Ventana de configuración.
 *
 * Se encarga solo de la interfaz: rellenar el formulario, mostrar errores y
 * avisar cuando el usuario guarda. La validación está en logic/settings.js y
 * el guardado lo decide quien la usa (main.js) a través de onSave.
 */
(function (App) {
    'use strict';

    const { formatDurationInput, formatDuration, parseDuration } = App.utils.time;
    const { DEFAULT_SETTINGS, parseSettingsForm } = App.logic.settings;

    const DAY_COUNT = 5;

    /** Busca los elementos del formulario una sola vez. */
    function getElements(dialog) {
        const byId = (id) => dialog.querySelector(`#${id}`);
        const dailyInputs = [];
        for (let i = 0; i < DAY_COUNT; i++) dailyInputs.push(byId(`settings-daily-${i}`));

        return {
            form: byId('settings-form'),
            weekly: byId('settings-weekly'),
            daily: dailyInputs,
            lunch: byId('settings-lunch'),
            dailyTotal: byId('settings-daily-total'),
            resetButton: byId('settings-reset'),
            cancelButton: byId('settings-cancel'),
        };
    }

    /** Relaciona cada clave de error de parseSettingsForm con su campo. */
    function getFieldsByErrorKey(elements) {
        const fields = { weekly: elements.weekly, lunch: elements.lunch };
        elements.daily.forEach((input, index) => { fields[`daily${index}`] = input; });
        return fields;
    }

    function fillForm(elements, settings) {
        elements.weekly.value = formatDurationInput(settings.weeklyTargetMinutes);
        elements.daily.forEach((input, index) => {
            input.value = formatDurationInput(settings.dailyTargetMinutes[index]);
        });
        elements.lunch.value = String(settings.defaultLunchMinutes);
    }

    function readForm(elements) {
        return {
            weekly: elements.weekly.value,
            daily: elements.daily.map((input) => input.value),
            lunch: elements.lunch.value,
        };
    }

    function showErrors(elements, errors) {
        const fields = getFieldsByErrorKey(elements);

        Object.entries(fields).forEach(([key, input]) => {
            const errorElement = document.getElementById(`${input.id}-error`);
            const message = errors[key];

            input.setAttribute('aria-invalid', message ? 'true' : 'false');
            errorElement.textContent = message || '';
            errorElement.hidden = !message;
        });
    }

    /**
     * Muestra la suma de las horas por día y avisa si no coincide con el objetivo semanal.
     * Se actualiza mientras el usuario escribe.
     */
    function updateDailyTotal(elements) {
        const dailyMinutes = elements.daily.map((input) => parseDuration(input.value));
        const weeklyMinutes = parseDuration(elements.weekly.value);

        if (dailyMinutes.includes(null)) {
            elements.dailyTotal.textContent = '';
            elements.dailyTotal.removeAttribute('data-kind');
            return;
        }

        const total = dailyMinutes.reduce((sum, minutes) => sum + minutes, 0);
        let message = `Suma de los días: ${formatDuration(total)}.`;
        let kind = 'ok';

        if (weeklyMinutes !== null && total !== weeklyMinutes) {
            const difference = weeklyMinutes - total;
            message += ` El objetivo semanal es ${formatDuration(weeklyMinutes)}: ` +
                `la diferencia (${formatDuration(difference, { showSign: true })}) ` +
                'se repartirá entre lunes y jueves.';
            kind = 'warning';
        }

        elements.dailyTotal.textContent = message;
        elements.dailyTotal.dataset.kind = kind;
    }

    /**
     * Prepara la ventana de configuración.
     *
     * @param {Object} options
     * @param {HTMLDialogElement} options.dialog
     * @param {HTMLElement} options.openButton
     * @param {() => Object} options.getSettings - Devuelve la configuración actual.
     * @param {(settings: Object) => boolean} options.onSave - Guarda; devuelve false si falla.
     */
    function init({ dialog, openButton, getSettings, onSave }) {
        const elements = getElements(dialog);

        function open() {
            fillForm(elements, getSettings());
            showErrors(elements, {});
            updateDailyTotal(elements);
            dialog.showModal();
            elements.weekly.focus();
        }

        function close() {
            dialog.close();
            openButton.focus();
        }

        function handleSubmit(event) {
            event.preventDefault();

            const { settings, errors } = parseSettingsForm(readForm(elements));
            showErrors(elements, errors);

            if (!settings) {
                const firstInvalid = elements.form.querySelector('[aria-invalid="true"]');
                if (firstInvalid) firstInvalid.focus();
                return;
            }

            if (onSave(settings)) close();
        }

        function handleReset() {
            fillForm(elements, DEFAULT_SETTINGS);
            showErrors(elements, {});
            updateDailyTotal(elements);
        }

        openButton.addEventListener('click', open);
        elements.cancelButton.addEventListener('click', close);
        elements.resetButton.addEventListener('click', handleReset);
        elements.form.addEventListener('submit', handleSubmit);
        elements.form.addEventListener('input', () => updateDailyTotal(elements));
    }

    App.ui.settingsDialog = {
        init,
    };
})(window.App);
