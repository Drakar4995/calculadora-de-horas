/**
 * Pruebas del cálculo mensual.
 *
 * Diciembre de 2026 empieza en martes y acaba en jueves:
 *   semana del 30 nov (partida: 1–4 dic), 7, 14, 21 y 28 dic (partida: 28–31 dic).
 */
(function (App, TestRunner) {
    'use strict';

    const { describe, it, assert } = TestRunner;
    const { calculateMonth, getMonthMondays } = App.logic.month;
    const { createEmptyDay, createEmptyWeek, DAY_TYPES } = App.logic.week;
    const { toISODate } = App.utils.date;
    const { formatTime } = App.utils.time;

    const H = (hours) => hours * 60;
    const DECEMBER = 11;

    // 8h, 9h, 9h, 8h, 6h = 40h (como en las pruebas de la semana).
    const SETTINGS = {
        weeklyTargetMinutes: H(40),
        dailyTargetMinutes: [H(8), H(9), H(9), H(8), H(6)],
        defaultLunchMinutes: 45,
    };

    /** Día cerrado con los minutos indicados: entra a las 08:00 y come de 14:00 a 14:45. */
    function workedDay(minutes) {
        return {
            ...createEmptyDay(),
            entry: '08:00',
            lunchStart: '14:00',
            lunchEnd: '14:45',
            exit: formatTime(H(14) + 45 + (minutes - H(6))),
        };
    }

    /** Devuelve getWeek() a partir de un objeto { "YYYY-MM-DD": semana }. */
    function weeksFrom(saved) {
        return (weekKey) => saved[weekKey] || createEmptyWeek();
    }

    describe('month.getMonthMondays', () => {
        it('diciembre de 2026 tiene 5 semanas, de la del 30 nov a la del 28 dic', () => {
            assert.deepEqual(getMonthMondays(2026, DECEMBER).map(toISODate),
                ['2026-11-30', '2026-12-07', '2026-12-14', '2026-12-21', '2026-12-28']);
        });

        it('no incluye una semana cuyos laborables son todos del mes anterior', () => {
            // Marzo de 2026 empieza en domingo: la semana del 23 feb no tiene laborables en marzo.
            assert.equal(toISODate(getMonthMondays(2026, 2)[0]), '2026-03-02');
        });

        it('incluye la semana partida del principio de mes', () => {
            // Enero de 2027 empieza en viernes: la semana del 28 dic aporta el viernes 1.
            assert.equal(toISODate(getMonthMondays(2027, 0)[0]), '2026-12-28');
        });
    });

    describe('month.calculateMonth', () => {
        it('sin datos: 23 días laborables y objetivo de 186h', () => {
            const month = calculateMonth(2026, DECEMBER, weeksFrom({}), SETTINGS);
            // 1–4 dic (9+9+8+6) + 3 semanas de 40h + 28–31 dic (8+9+9+8).
            assert.equal(month.workingDays, 23);
            assert.equal(month.days.length, 23);
            assert.equal(month.targetMinutes, H(186));
            assert.equal(month.workedMinutes, 0);
            assert.equal(month.remainingMinutes, H(186));
            assert.equal(month.balanceMinutes, 0);
            assert.equal(month.isComplete, false);
        });

        it('la lista de días solo tiene fechas del mes y en orden', () => {
            const month = calculateMonth(2026, DECEMBER, weeksFrom({}), SETTINGS);
            assert.equal(toISODate(month.days[0].date), '2026-12-01');
            assert.equal(toISODate(month.days[22].date), '2026-12-31');
            assert.isTrue(month.days.every((day) => day.date.getMonth() === DECEMBER));
        });

        it('una semana entera da las mismas cifras que su resumen semanal (objetivo propio de 35h)', () => {
            const week = { targetOverrideMinutes: H(35), days: [0, 1, 2, 3, 4].map(() => workedDay(H(7))) };
            const month = calculateMonth(2026, DECEMBER, weeksFrom({ '2026-12-14': week }), SETTINGS);
            const row = month.weeks.find((item) => item.weekKey === '2026-12-14');

            assert.equal(row.isWhole, true);
            assert.equal(row.targetMinutes, H(35));
            assert.equal(row.workedMinutes, H(35));
            assert.equal(row.balanceMinutes, 0, 'semana completa: horas extra semanales, no la suma diaria');
            assert.equal(row.isComplete, true);
        });

        it('de una semana partida solo cuentan los días del mes', () => {
            // Semana del 30 nov: el lunes 30 es de noviembre y no debe contar.
            const days = [workedDay(H(10)), workedDay(H(10)), ...[0, 1, 2].map(() => createEmptyDay())];
            const week = { targetOverrideMinutes: null, days };
            const month = calculateMonth(2026, DECEMBER, weeksFrom({ '2026-11-30': week }), SETTINGS);
            const row = month.weeks[0];

            assert.equal(row.isWhole, false);
            assert.equal(row.dayCount, 4);
            assert.equal(row.workedMinutes, H(10), 'solo el martes 1 de diciembre');
            assert.equal(row.balanceMinutes, H(1), 'martes: 10h trabajadas − 9h');
            assert.equal(month.workedMinutes, H(10));
            assert.equal(month.closedDays, 1);
        });

        it('el total del mes es la suma de sus semanas', () => {
            const month = calculateMonth(2026, DECEMBER, weeksFrom({
                '2026-12-07': { targetOverrideMinutes: null, days: [workedDay(H(9)), ...[0, 1, 2, 3].map(() => createEmptyDay())] },
            }), SETTINGS);
            const total = (key) => month.weeks.reduce((sum, week) => sum + week[key], 0);

            assert.equal(month.targetMinutes, total('targetMinutes'));
            assert.equal(month.workedMinutes, total('workedMinutes'));
            assert.equal(month.balanceMinutes, H(1), 'lunes 7: 9h trabajadas − 8h');
        });

        it('cuenta las ausencias del mes por tipo y no las del mes vecino', () => {
            const withType = (dayType, extra) => ({ ...createEmptyDay(), dayType, ...extra });
            const saved = {
                // El lunes 30 nov es festivo pero es de noviembre: no cuenta.
                '2026-11-30': { targetOverrideMinutes: null, days: [
                    withType(DAY_TYPES.HOLIDAY), createEmptyDay(), createEmptyDay(), createEmptyDay(), createEmptyDay(),
                ] },
                '2026-12-21': { targetOverrideMinutes: null, days: [
                    withType(DAY_TYPES.VACATION), withType(DAY_TYPES.VACATION), withType(DAY_TYPES.HALF_VACATION),
                    withType(DAY_TYPES.CUSTOM, { absenceMinutes: H(2) }), withType(DAY_TYPES.HOLIDAY),
                ] },
            };
            const { absences, workingDays } = calculateMonth(2026, DECEMBER, weeksFrom(saved), SETTINGS);

            assert.equal(absences.holidayDays, 1);
            assert.equal(absences.vacationDays, 2);
            assert.equal(absences.halfVacationDays, 1);
            assert.equal(absences.customDays, 1);
            assert.equal(absences.totalMinutes, H(8) + H(8) + H(4) + H(2) + H(8));
            assert.equal(workingDays, 20, '23 laborables − 3 días libres (2 vacaciones y 1 festivo)');
        });

        it('el objetivo del mes descuenta las ausencias', () => {
            const vacationWeek = { targetOverrideMinutes: null, days: [0, 1, 2, 3, 4].map(() => (
                { ...createEmptyDay(), dayType: DAY_TYPES.VACATION }
            )) };
            const month = calculateMonth(2026, DECEMBER, weeksFrom({ '2026-12-14': vacationWeek }), SETTINGS);
            assert.equal(month.targetMinutes, H(186 - 40));
        });
    });
})(window.App, window.TestRunner);
