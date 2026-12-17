/**
 * Copia de seguridad en JSON: crear, leer y resumir antes de importar.
 *
 * Formato del archivo:
 *   {
 *     "app": "calculadora-horas",
 *     "version": 1,
 *     "exportedAt": "2026-12-16T20:00:00.000Z",
 *     "settings": { ...configuración... },
 *     "weeks": { "2026-12-14": { targetOverrideMinutes, days }, ... }
 *   }
 *
 * Al importar se COMBINA: las semanas de la copia sustituyen a las que ya
 * existan con la misma fecha y el resto de semanas guardadas se mantienen.
 *
 * Es una lógica pura: no toca el DOM ni el almacenamiento.
 */
(function (App) {
    'use strict';

    const BACKUP_APP = 'calculadora-horas';
    const BACKUP_VERSION = 1;

    const ERRORS = Object.freeze({
        NOT_JSON: 'El archivo no es una copia de seguridad válida (no se puede leer).',
        WRONG_APP: 'El archivo no es una copia de seguridad de la calculadora de horas.',
        NEWER_VERSION: 'La copia es de una versión más reciente de la aplicación.',
        NO_DATA: 'La copia no contiene datos para importar.',
    });

    /** Indica si un texto es la clave de una semana: un lunes en formato "YYYY-MM-DD". */
    function isWeekKey(value) {
        const { parseISODate, getWeekdayIndex } = App.utils.date;
        const date = parseISODate(value);
        return date !== null && getWeekdayIndex(date) === 0;
    }

    /**
     * Crea el contenido de una copia de seguridad.
     * @param {Object} data
     * @param {Object} data.settings - Configuración.
     * @param {Object<string, Object>} data.weeks - Semanas guardadas por clave "YYYY-MM-DD".
     * @param {Date} data.exportedAt - Momento de la exportación.
     * @returns {Object} Objeto listo para JSON.stringify.
     */
    function createBackup({ settings, weeks, exportedAt }) {
        return {
            app: BACKUP_APP,
            version: BACKUP_VERSION,
            exportedAt: exportedAt.toISOString(),
            settings,
            weeks,
        };
    }

    /**
     * Lee y valida el texto de una copia de seguridad.
     * Los datos se limpian igual que al cargarlos del navegador: lo que no sea
     * válido toma el valor por defecto y las claves de semana incorrectas se descartan.
     *
     * @param {string} text - Contenido del archivo.
     * @returns {{backup: {settings: Object|null, weeks: Object<string, Object>}|null, error: string|null}}
     */
    function parseBackup(text) {
        const { normalizeSettings } = App.logic.settings;
        const { normalizeWeek, isWeekEmpty } = App.logic.week;

        let raw;
        try {
            raw = JSON.parse(text);
        } catch (error) {
            return { backup: null, error: ERRORS.NOT_JSON };
        }

        if (!raw || typeof raw !== 'object' || raw.app !== BACKUP_APP) {
            return { backup: null, error: ERRORS.WRONG_APP };
        }
        if (!Number.isInteger(raw.version) || raw.version > BACKUP_VERSION) {
            return { backup: null, error: ERRORS.NEWER_VERSION };
        }

        const settings = raw.settings && typeof raw.settings === 'object' ? normalizeSettings(raw.settings) : null;

        const weeks = {};
        const rawWeeks = raw.weeks && typeof raw.weeks === 'object' ? raw.weeks : {};
        Object.keys(rawWeeks).sort().forEach((weekKey) => {
            if (!isWeekKey(weekKey)) return;
            const week = normalizeWeek(rawWeeks[weekKey]);
            if (!isWeekEmpty(week)) weeks[weekKey] = week;
        });

        if (settings === null && Object.keys(weeks).length === 0) {
            return { backup: null, error: ERRORS.NO_DATA };
        }

        return { backup: { settings, weeks }, error: null };
    }

    /**
     * Resume lo que hará la importación, para pedir confirmación.
     * @param {{settings: Object|null, weeks: Object}} backup - Resultado de parseBackup.
     * @param {string[]} existingWeekKeys - Semanas ya guardadas en el navegador.
     * @returns {{totalWeeks: number, newWeeks: number, replacedWeeks: number, hasSettings: boolean}}
     */
    function summarizeImport(backup, existingWeekKeys) {
        const keys = Object.keys(backup.weeks);
        const replacedWeeks = keys.filter((key) => existingWeekKeys.includes(key)).length;

        return {
            totalWeeks: keys.length,
            newWeeks: keys.length - replacedWeeks,
            replacedWeeks,
            hasSettings: backup.settings !== null,
        };
    }

    App.logic.backup = {
        BACKUP_APP,
        BACKUP_VERSION,
        ERRORS,
        isWeekKey,
        createBackup,
        parseBackup,
        summarizeImport,
    };
})(window.App);
