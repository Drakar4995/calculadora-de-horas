/**
 * Exportación a CSV para abrir en Excel.
 *
 * Una fila por día laborable de cada semana guardada. Se usa el formato que
 * Excel en español abre directamente:
 *   - Separador ";" (la coma es el separador decimal en español).
 *   - Fechas "DD/MM/YYYY".
 *   - Horas en decimal con coma ("8,50" = 8h 30min), para poder sumarlas.
 *
 * Los cálculos usan la configuración actual. Es una lógica pura: no toca el DOM.
 */
(function (App) {
    'use strict';

    const SEPARATOR = ';';
    const LINE_BREAK = '\r\n';

    const HEADERS = [
        'Semana', 'Fecha', 'Día', 'Tipo de día',
        'Entrada', 'Salida a comer', 'Regreso de comer', 'Salida', 'Pausas',
        'Horas objetivo', 'Horas trabajadas', 'Horas extra',
    ];

    /** Pone comillas a un valor si contiene el separador, comillas o saltos de línea. */
    function escapeCell(value) {
        const text = value === null || value === undefined ? '' : String(value);
        return /[";\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
    }

    /** Minutos → horas decimales con coma: 510 → "8,50", -30 → "-0,50". Vacío si no hay valor. */
    function formatDecimalHours(minutes) {
        if (!Number.isFinite(minutes)) return '';
        return (minutes / 60).toFixed(2).replace('.', ',');
    }

    function formatDate(date) {
        const pad = (number) => String(number).padStart(2, '0');
        return `${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${date.getFullYear()}`;
    }

    /** Convierte una lista de filas (arrays de valores) en texto CSV. */
    function toCsv(rows) {
        return rows.map((row) => row.map(escapeCell).join(SEPARATOR)).join(LINE_BREAK) + LINE_BREAK;
    }

    /** Filas de los 5 días de una semana. */
    function buildWeekRows(weekKey, week, settings) {
        const { parseISODate, addDays, formatWeekdayName } = App.utils.date;
        const { calculateWeek } = App.logic.week;

        const monday = parseISODate(weekKey);
        const calculation = calculateWeek(week.days, settings, { targetOverrideMinutes: week.targetOverrideMinutes });

        return calculation.days.map((dayCalc, index) => {
            const day = week.days[index];
            const times = dayCalc.isDayOff ? ['', '', '', ''] : [day.entry, day.lunchStart, day.lunchEnd, day.exit];
            const worked = dayCalc.isClosed ? dayCalc.result.workedMinutes : null;
            const breakMinutes = dayCalc.result ? dayCalc.result.breakMinutes : 0;

            return [
                weekKey,
                formatDate(addDays(monday, index)),
                formatWeekdayName(addDays(monday, index)),
                dayCalc.label,
                ...times,
                breakMinutes > 0 ? formatDecimalHours(breakMinutes) : '',
                formatDecimalHours(dayCalc.targetMinutes),
                formatDecimalHours(worked),
                formatDecimalHours(dayCalc.extraMinutes),
            ];
        });
    }

    /**
     * Genera el CSV de todas las semanas.
     * @param {Object<string, Object>} weeks - Semanas por clave "YYYY-MM-DD".
     * @param {Object} settings - Configuración actual.
     * @returns {string}
     */
    function buildWeeksCsv(weeks, settings) {
        const rows = [HEADERS];
        Object.keys(weeks).sort().forEach((weekKey) => {
            rows.push(...buildWeekRows(weekKey, weeks[weekKey], settings));
        });
        return toCsv(rows);
    }

    App.logic.csv = {
        HEADERS,
        escapeCell,
        formatDecimalHours,
        toCsv,
        buildWeeksCsv,
    };
})(window.App);
