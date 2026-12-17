/**
 * Sección "Copia de seguridad" de la ventana de configuración.
 *
 * - Exportar copia (JSON) y exportar para Excel (CSV).
 * - Importar copia (JSON): se elige el archivo, se muestra un resumen de lo
 *   que va a cambiar y solo se importa si el usuario lo confirma.
 *
 * No lee ni guarda datos: lo hace main.js a través de las funciones que recibe.
 */
(function (App) {
    'use strict';

    function plural(count, singular, pluralText) {
        return `${count} ${count === 1 ? singular : pluralText}`;
    }

    /**
     * Texto de confirmación a partir de summarizeImport().
     * @param {{totalWeeks: number, newWeeks: number, replacedWeeks: number, hasSettings: boolean}} summary
     */
    function describeImport(summary) {
        const parts = [];

        if (summary.totalWeeks > 0) {
            let text = `La copia tiene ${plural(summary.totalWeeks, 'semana', 'semanas')}`;
            const details = [];
            if (summary.newWeeks > 0) details.push(plural(summary.newWeeks, 'nueva', 'nuevas'));
            if (summary.replacedWeeks > 0) {
                details.push(summary.replacedWeeks === 1
                    ? '1 ya existe y se sustituirá'
                    : `${summary.replacedWeeks} ya existen y se sustituirán`);
            }
            text += details.length > 0 ? `: ${details.join(' y ')}.` : '.';
            parts.push(text);
        }
        if (summary.hasSettings) parts.push('También se sustituirá tu configuración.');
        parts.push('El resto de semanas guardadas no se tocan.');

        return parts.join(' ');
    }

    /**
     * Prepara la sección.
     *
     * @param {Object} options
     * @param {HTMLDialogElement} options.dialog - Ventana que contiene la sección.
     * @param {() => void} options.onExportJson
     * @param {() => void} options.onExportCsv
     * @param {(text: string) => {summary: Object|null, error: string|null, apply: (() => boolean)|null}}
     *        options.onPrepareImport - Valida el archivo y devuelve cómo aplicarlo.
     */
    function init({ dialog, onExportJson, onExportCsv, onPrepareImport }) {
        const byId = (id) => dialog.querySelector(`#${id}`);
        const elements = {
            exportJson: byId('backup-export-json'),
            exportCsv: byId('backup-export-csv'),
            importButton: byId('backup-import'),
            fileInput: byId('backup-file'),
            confirm: byId('backup-confirm'),
            confirmText: byId('backup-confirm-text'),
            confirmOk: byId('backup-confirm-ok'),
            confirmCancel: byId('backup-confirm-cancel'),
            error: byId('backup-error'),
        };

        let pendingApply = null;

        function showError(message) {
            elements.error.textContent = message || '';
            elements.error.hidden = !message;
        }

        function reset() {
            pendingApply = null;
            elements.fileInput.value = '';
            elements.confirm.hidden = true;
            showError(null);
        }

        async function handleFileChosen() {
            const file = elements.fileInput.files[0];
            if (!file) return;

            let text;
            try {
                text = await file.text();
            } catch (error) {
                text = '';
            }

            const { summary, error, apply } = onPrepareImport(text);
            elements.fileInput.value = ''; // Permite volver a elegir el mismo archivo.

            if (error) {
                reset();
                showError(error);
                return;
            }

            showError(null);
            pendingApply = apply;
            elements.confirmText.textContent = describeImport(summary);
            elements.confirm.hidden = false;
            elements.confirmOk.focus();
        }

        function handleConfirm() {
            if (!pendingApply) return;
            const ok = pendingApply();
            reset();
            if (ok) dialog.close();
        }

        elements.exportJson.addEventListener('click', onExportJson);
        elements.exportCsv.addEventListener('click', onExportCsv);
        elements.importButton.addEventListener('click', () => {
            reset();
            elements.fileInput.click();
        });
        elements.fileInput.addEventListener('change', handleFileChosen);
        elements.confirmOk.addEventListener('click', handleConfirm);
        elements.confirmCancel.addEventListener('click', () => {
            reset();
            elements.importButton.focus();
        });
        dialog.addEventListener('close', reset);
    }

    App.ui.backupPanel = {
        describeImport,
        init,
    };
})(window.App);
