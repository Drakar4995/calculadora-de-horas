/**
 * Cálculo de un mes a partir de las semanas.
 *
 * Reglas:
 *   - Cada día cuenta en su propio mes: una semana que cae entre dos meses
 *     (p. ej. lunes 29 dic – viernes 2 ene) aporta sus días a cada mes.
 *   - Una semana entera dentro del mes da las mismas cifras que su resumen
 *     semanal (objetivo, trabajado y saldo u horas extra si está completa).
 *   - De una semana partida solo cuentan los días del mes: la suma de sus
 *     objetivos diarios, lo trabajado en los días cerrados y su saldo.
 *   - Los totales del mes son la suma de sus semanas.
 *
 * Es una lógica pura: no lee el almacenamiento ni toca el DOM. Recibe una
 * función que devuelve cada semana (vacía si no hay nada guardado).
 */
(function (App) {
    'use strict';

    const { addDays, getMonday, toISODate } = App.utils.date;
    const { calculateWeek, DAY_TYPES } = App.logic.week;

    const WORKING_DAYS_PER_WEEK = 5;

    function sum(numbers) {
        return numbers.reduce((total, value) => total + value, 0);
    }

    /** Lunes de todas las semanas que tienen algún día laborable en el mes. */
    function getMonthMondays(year, monthIndex) {
        const firstDay = new Date(year, monthIndex, 1);
        const lastDay = new Date(year, monthIndex + 1, 0);
        const mondays = [];

        for (let monday = getMonday(firstDay); monday <= lastDay; monday = addDays(monday, 7)) {
            const hasWorkingDayInMonth = [0, 1, 2, 3, 4].some(
                (index) => addDays(monday, index).getMonth() === monthIndex
            );
            if (hasWorkingDayInMonth) mondays.push(monday);
        }
        return mondays;
    }

    /** Fila de un día para la lista del mes. */
    function buildDayRow(date, weekKey, day, dayCalc) {
        return {
            date,
            weekKey,
            dayType: dayCalc.dayType,
            label: dayCalc.label,
            isDayOff: dayCalc.isDayOff,
            isClosed: dayCalc.isClosed,
            hasErrors: Boolean(dayCalc.result && dayCalc.result.errors.length > 0),
            entry: dayCalc.isDayOff ? '' : day.entry,
            lunchStart: dayCalc.isDayOff ? '' : day.lunchStart,
            lunchEnd: dayCalc.isDayOff ? '' : day.lunchEnd,
            exit: dayCalc.isDayOff ? '' : day.exit,
            targetMinutes: dayCalc.targetMinutes,
            workedMinutes: dayCalc.isClosed ? dayCalc.result.workedMinutes : null,
            breakMinutes: dayCalc.result ? dayCalc.result.breakMinutes : 0,
            extraMinutes: dayCalc.extraMinutes,
            absenceMinutes: dayCalc.absenceMinutes,
        };
    }

    /** Fila de una semana, solo con sus días del mes. */
    function buildWeekRow(monday, weekCalc, dayRows) {
        const isWhole = dayRows.length === WORKING_DAYS_PER_WEEK;
        const workingRows = dayRows.filter((row) => !row.isDayOff);
        const isComplete = workingRows.every((row) => row.isClosed);

        if (isWhole) {
            return {
                monday,
                weekKey: toISODate(monday),
                isWhole,
                dayCount: dayRows.length,
                targetMinutes: weekCalc.targetMinutes,
                workedMinutes: weekCalc.workedMinutes,
                balanceMinutes: weekCalc.isComplete ? weekCalc.extraMinutes : weekCalc.balanceMinutes,
                isComplete: weekCalc.isComplete,
            };
        }

        return {
            monday,
            weekKey: toISODate(monday),
            isWhole,
            dayCount: dayRows.length,
            targetMinutes: sum(dayRows.map((row) => row.targetMinutes)),
            workedMinutes: sum(workingRows.map((row) => row.workedMinutes || 0)),
            balanceMinutes: sum(dayRows.map((row) => row.extraMinutes || 0)),
            isComplete,
        };
    }

    /** Cuenta los días de ausencia del mes por tipo. */
    function countAbsences(dayRows) {
        const count = (type) => dayRows.filter((row) => row.dayType === type).length;
        return {
            holidayDays: count(DAY_TYPES.HOLIDAY),
            vacationDays: count(DAY_TYPES.VACATION),
            halfVacationDays: count(DAY_TYPES.HALF_VACATION),
            customDays: dayRows.filter((row) => row.dayType === DAY_TYPES.CUSTOM && row.absenceMinutes > 0).length,
            totalMinutes: sum(dayRows.map((row) => row.absenceMinutes)),
        };
    }

    /**
     * Calcula un mes.
     *
     * @param {number} year
     * @param {number} monthIndex - 0 = enero … 11 = diciembre.
     * @param {(weekKey: string) => {targetOverrideMinutes: number|null, days: Object[]}} getWeek
     * @param {Object} settings - Configuración actual.
     * @returns {Object} Totales, semanas, días y ausencias del mes.
     */
    function calculateMonth(year, monthIndex, getWeek, settings) {
        const weeks = [];
        const days = [];

        getMonthMondays(year, monthIndex).forEach((monday) => {
            const weekKey = toISODate(monday);
            const week = getWeek(weekKey);
            const weekCalc = calculateWeek(week.days, settings, { targetOverrideMinutes: week.targetOverrideMinutes });

            const dayRows = [];
            weekCalc.days.forEach((dayCalc, index) => {
                const date = addDays(monday, index);
                if (date.getMonth() === monthIndex) {
                    dayRows.push(buildDayRow(date, weekKey, week.days[index], dayCalc));
                }
            });

            weeks.push(buildWeekRow(monday, weekCalc, dayRows));
            days.push(...dayRows);
        });

        const targetMinutes = sum(weeks.map((week) => week.targetMinutes));
        const workedMinutes = sum(weeks.map((week) => week.workedMinutes));
        const workingDays = days.filter((day) => !day.isDayOff);

        return {
            year,
            monthIndex,
            targetMinutes,
            workedMinutes,
            remainingMinutes: Math.max(0, targetMinutes - workedMinutes),
            balanceMinutes: sum(weeks.map((week) => week.balanceMinutes)),
            closedDays: workingDays.filter((day) => day.isClosed).length,
            workingDays: workingDays.length,
            isComplete: workingDays.every((day) => day.isClosed),
            absences: countAbsences(days),
            weeks,
            days,
        };
    }

    App.logic.month = {
        getMonthMondays,
        calculateMonth,
    };
})(window.App);
