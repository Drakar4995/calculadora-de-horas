/**
 * Utilidades de horas y duraciones.
 *
 * Internamente toda la aplicación trabaja en MINUTOS (números enteros):
 *   - Una hora del reloj "08:30" → 510 (minutos desde las 00:00).
 *   - Una duración de 8h 30min   → 510 (minutos).
 * Trabajar con enteros evita errores de redondeo con decimales.
 *
 * Todas las funciones son puras: no tocan el DOM ni el almacenamiento.
 */
(function (App) {
    'use strict';

    const MINUTES_PER_HOUR = 60;
    const MINUTES_PER_DAY = 24 * MINUTES_PER_HOUR;

    /** Hora de reloj "H:MM" o "HH:MM" entre 00:00 y 23:59. */
    const TIME_PATTERN = /^([01]?\d|2[0-3]):([0-5]\d)$/;

    /** Duración en formato "H:MM" (horas sin límite). */
    const DURATION_CLOCK_PATTERN = /^(\d+):([0-5]\d)$/;

    /** Duración en horas decimales: "8", "8.5" o "8,5". */
    const DURATION_DECIMAL_PATTERN = /^\d+([.,]\d+)?$/;

    function padTwo(number) {
        return String(number).padStart(2, '0');
    }

    /**
     * Convierte una hora de reloj en minutos desde medianoche.
     * @param {string} value - Hora en formato "HH:MM" (p. ej. "08:30").
     * @returns {number|null} Minutos (p. ej. 510) o null si no es válida.
     */
    function parseTime(value) {
        if (typeof value !== 'string') return null;

        const match = value.trim().match(TIME_PATTERN);
        if (!match) return null;

        return Number(match[1]) * MINUTES_PER_HOUR + Number(match[2]);
    }

    /** Indica si un texto es una hora de reloj válida ("HH:MM"). */
    function isValidTime(value) {
        return parseTime(value) !== null;
    }

    /**
     * Convierte minutos desde medianoche en una hora de reloj "HH:MM".
     * Si se pasa de medianoche, vuelve a empezar (1500 → "01:00").
     * @param {number} totalMinutes
     * @returns {string} Hora "HH:MM" o cadena vacía si el valor no es un número.
     */
    function formatTime(totalMinutes) {
        if (!Number.isFinite(totalMinutes)) return '';

        const rounded = Math.round(totalMinutes);
        const minutesOfDay = ((rounded % MINUTES_PER_DAY) + MINUTES_PER_DAY) % MINUTES_PER_DAY;
        const hours = Math.floor(minutesOfDay / MINUTES_PER_HOUR);
        const minutes = minutesOfDay % MINUTES_PER_HOUR;

        return `${padTwo(hours)}:${padTwo(minutes)}`;
    }

    /**
     * Convierte una duración en texto legible.
     *   510 → "8h 30min" · 480 → "8h" · 45 → "45min" · 0 → "0h" · -75 → "-1h 15min"
     * @param {number} totalMinutes
     * @param {{ showSign?: boolean }} [options] - showSign añade "+" a los positivos
     *        (útil para horas extra).
     * @returns {string}
     */
    function formatDuration(totalMinutes, options) {
        if (!Number.isFinite(totalMinutes)) return '';

        const showSign = Boolean(options && options.showSign);
        const rounded = Math.round(totalMinutes);
        const absolute = Math.abs(rounded);
        const hours = Math.floor(absolute / MINUTES_PER_HOUR);
        const minutes = absolute % MINUTES_PER_HOUR;

        let text;
        if (hours > 0 && minutes > 0) text = `${hours}h ${minutes}min`;
        else if (minutes > 0) text = `${minutes}min`;
        else text = `${hours}h`;

        if (rounded < 0) return `-${text}`;
        if (showSign && rounded > 0) return `+${text}`;
        return text;
    }

    /**
     * Convierte una duración en el formato editable "H:MM" (para rellenar campos).
     *   480 → "8:00" · 510 → "8:30" · 2400 → "40:00"
     * @param {number} totalMinutes - Minutos (≥ 0).
     * @returns {string}
     */
    function formatDurationInput(totalMinutes) {
        if (!Number.isFinite(totalMinutes) || totalMinutes < 0) return '';

        const rounded = Math.round(totalMinutes);
        const hours = Math.floor(rounded / MINUTES_PER_HOUR);
        return `${hours}:${padTwo(rounded % MINUTES_PER_HOUR)}`;
    }

    /**
     * Interpreta una duración escrita por el usuario.
     * Acepta "8:30", "8.5", "8,5" u "8" (todas equivalen a 8h 30min salvo la última).
     * @param {string|number} value
     * @returns {number|null} Minutos o null si no es válida.
     */
    function parseDuration(value) {
        if (typeof value === 'number') {
            return Number.isFinite(value) && value >= 0 ? hoursToMinutes(value) : null;
        }
        if (typeof value !== 'string') return null;

        const text = value.trim();

        const clockMatch = text.match(DURATION_CLOCK_PATTERN);
        if (clockMatch) {
            return Number(clockMatch[1]) * MINUTES_PER_HOUR + Number(clockMatch[2]);
        }

        if (DURATION_DECIMAL_PATTERN.test(text)) {
            return hoursToMinutes(Number(text.replace(',', '.')));
        }

        return null;
    }

    /** Convierte horas (admite decimales) en minutos enteros. 8.5 → 510 */
    function hoursToMinutes(hours) {
        return Math.round(hours * MINUTES_PER_HOUR);
    }

    /** Convierte minutos en horas decimales. 510 → 8.5 */
    function minutesToHours(minutes) {
        return minutes / MINUTES_PER_HOUR;
    }

    /**
     * Minutos transcurridos entre dos horas de reloj del mismo día.
     * @param {string} startTime - "HH:MM"
     * @param {string} endTime - "HH:MM"
     * @returns {number|null} Diferencia en minutos (negativa si end es anterior)
     *          o null si alguna hora no es válida.
     */
    function diffTimes(startTime, endTime) {
        const start = parseTime(startTime);
        const end = parseTime(endTime);
        if (start === null || end === null) return null;

        return end - start;
    }

    App.utils.time = {
        MINUTES_PER_HOUR,
        MINUTES_PER_DAY,
        parseTime,
        isValidTime,
        formatTime,
        formatDuration,
        formatDurationInput,
        parseDuration,
        hoursToMinutes,
        minutesToHours,
        diffTimes,
    };
})(window.App);
