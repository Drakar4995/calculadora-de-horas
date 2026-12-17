/**
 * Utilidades de fechas.
 *
 * Las semanas se identifican por la fecha de su lunes en formato "YYYY-MM-DD"
 * (p. ej. "2026-12-14"). Ese texto es la clave con la que se guardará cada
 * semana en localStorage.
 *
 * Todas las fechas se manejan en HORA LOCAL. No se usa toISOString() porque
 * convierte a UTC y, según la zona horaria, puede devolver el día anterior.
 */
(function (App) {
    'use strict';

    const ISO_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
    const WORKING_DAYS_PER_WEEK = 5;
    const LOCALE = 'es-ES';

    function padTwo(number) {
        return String(number).padStart(2, '0');
    }

    /** Devuelve una copia de la fecha a las 00:00 (hora local). */
    function startOfDay(date) {
        return new Date(date.getFullYear(), date.getMonth(), date.getDate());
    }

    /**
     * Convierte una fecha en texto "YYYY-MM-DD" (hora local).
     * @param {Date} date
     * @returns {string}
     */
    function toISODate(date) {
        return `${date.getFullYear()}-${padTwo(date.getMonth() + 1)}-${padTwo(date.getDate())}`;
    }

    /**
     * Convierte un texto "YYYY-MM-DD" en fecha local a las 00:00.
     * @param {string} value
     * @returns {Date|null} null si el formato o la fecha no son válidos (p. ej. "2026-02-30").
     */
    function parseISODate(value) {
        if (typeof value !== 'string') return null;

        const match = value.match(ISO_DATE_PATTERN);
        if (!match) return null;

        const year = Number(match[1]);
        const monthIndex = Number(match[2]) - 1;
        const day = Number(match[3]);
        const date = new Date(year, monthIndex, day);

        // Si el día no existe, Date lo "desborda" al mes siguiente: lo detectamos.
        const isRealDate = date.getFullYear() === year &&
            date.getMonth() === monthIndex &&
            date.getDate() === day;

        return isRealDate ? date : null;
    }

    /** Devuelve una nueva fecha sumando (o restando) días. No modifica la original. */
    function addDays(date, days) {
        const result = startOfDay(date);
        result.setDate(result.getDate() + days);
        return result;
    }

    /**
     * Índice del día de la semana empezando en lunes.
     * @returns {number} 0 = lunes … 4 = viernes, 5 = sábado, 6 = domingo.
     */
    function getWeekdayIndex(date) {
        // getDay(): 0 = domingo … 6 = sábado. Lo desplazamos para que el lunes sea 0.
        return (date.getDay() + 6) % 7;
    }

    /** Devuelve el lunes (a las 00:00) de la semana a la que pertenece la fecha. */
    function getMonday(date) {
        return addDays(date, -getWeekdayIndex(date));
    }

    /** Devuelve las 5 fechas laborables (lunes a viernes) de la semana de la fecha dada. */
    function getWorkingDays(date) {
        const monday = getMonday(date);
        const days = [];
        for (let i = 0; i < WORKING_DAYS_PER_WEEK; i++) {
            days.push(addDays(monday, i));
        }
        return days;
    }

    /** Clave de la semana: el lunes en formato "YYYY-MM-DD". */
    function getWeekKey(date) {
        return toISODate(getMonday(date));
    }

    /** Indica si dos fechas son el mismo día (ignorando la hora). */
    function isSameDay(dateA, dateB) {
        return toISODate(dateA) === toISODate(dateB);
    }

    /** Nombre del día de la semana: "lunes", "martes"… */
    function formatWeekdayName(date) {
        return date.toLocaleDateString(LOCALE, { weekday: 'long' });
    }

    /** Fecha corta: "14 dic." */
    function formatShortDate(date) {
        return date.toLocaleDateString(LOCALE, { day: 'numeric', month: 'short' });
    }

    /** Fecha larga: "14 de diciembre de 2026" */
    function formatLongDate(date) {
        return date.toLocaleDateString(LOCALE, { day: 'numeric', month: 'long', year: 'numeric' });
    }

    /**
     * Rango de lunes a viernes de una semana, para el título de la vista:
     *   "14 – 18 de diciembre de 2026"
     *   "28 de diciembre de 2026 – 1 de enero de 2027" (si cambia de mes o de año)
     */
    function formatWeekRange(date) {
        const monday = getMonday(date);
        const friday = addDays(monday, WORKING_DAYS_PER_WEEK - 1);

        if (monday.getMonth() === friday.getMonth()) {
            return `${monday.getDate()} – ${formatLongDate(friday)}`;
        }
        if (monday.getFullYear() === friday.getFullYear()) {
            const mondayText = monday.toLocaleDateString(LOCALE, { day: 'numeric', month: 'long' });
            return `${mondayText} – ${formatLongDate(friday)}`;
        }
        return `${formatLongDate(monday)} – ${formatLongDate(friday)}`;
    }

    /** Mes y año: "diciembre de 2026". monthIndex: 0 = enero … 11 = diciembre. */
    function formatMonthYear(year, monthIndex) {
        return new Date(year, monthIndex, 1).toLocaleDateString(LOCALE, { month: 'long', year: 'numeric' });
    }

    App.utils.date = {
        formatMonthYear,
        formatWeekRange,
        WORKING_DAYS_PER_WEEK,
        startOfDay,
        toISODate,
        parseISODate,
        addDays,
        getWeekdayIndex,
        getMonday,
        getWorkingDays,
        getWeekKey,
        isSameDay,
        formatWeekdayName,
        formatShortDate,
        formatLongDate,
    };
})(window.App);
