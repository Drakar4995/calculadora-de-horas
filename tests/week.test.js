(function (App, TestRunner) {
    'use strict';

    const { describe, it, assert } = TestRunner;
    const { calculateWeek, createEmptyDay, distributeMinutes, DAY_TYPES } = App.logic.week;
    const { formatTime } = App.utils.time;

    const H = (hours) => hours * 60;

    // Configuración del ejemplo: 8h, 9h, 9h, 8h, 6h = 40h.
    const SETTINGS = {
        weeklyTargetMinutes: H(40),
        dailyTargetMinutes: [H(8), H(9), H(9), H(8), H(6)],
        defaultLunchMinutes: 45,
    };

    /** Semana vacía (5 días laborables sin fichajes). */
    function emptyWeek() {
        return [0, 1, 2, 3, 4].map(() => createEmptyDay());
    }

    /**
     * Día con fichajes completos que suman los minutos indicados.
     * Entra a las 08:00 y, si trabaja más de 6h, come de 14:00 a 14:45.
     */
    function workedDay(minutes) {
        const entry = H(8);
        if (minutes <= H(6)) {
            return { ...createEmptyDay(), entry: '08:00', exit: formatTime(entry + minutes) };
        }
        return {
            ...createEmptyDay(),
            entry: '08:00',
            lunchStart: '14:00',
            lunchEnd: '14:45',
            exit: formatTime(H(14) + 45 + (minutes - H(6))),
        };
    }

    const targetsOf = (week) => week.days.map((day) => day.targetMinutes);

    describe('week.distributeMinutes', () => {
        it('sin diferencia, cada día mantiene su referencia', () => {
            assert.deepEqual(distributeMinutes(H(17), [H(9), H(8)]), [H(9), H(8)]);
        });
        it('reparte la diferencia a partes iguales', () => {
            assert.deepEqual(distributeMinutes(H(18), [H(9), H(8)]), [H(9) + 30, H(8) + 30]);
        });
        it('los minutos sobrantes van a los primeros días', () => {
            assert.deepEqual(distributeMinutes(H(17) + 1, [H(9), H(8)]), [H(9) + 1, H(8)]);
        });
        it('resta la diferencia cuando sobran horas', () => {
            assert.deepEqual(distributeMinutes(H(16), [H(9), H(8)]), [H(8) + 30, H(7) + 30]);
        });
        it('ningún día queda en negativo', () => {
            assert.deepEqual(distributeMinutes(H(2), [H(1), H(8)]), [0, H(2)]);
        });
        it('total 0 deja todos los días a 0', () => {
            assert.deepEqual(distributeMinutes(0, [H(8), H(9)]), [0, 0]);
        });
    });

    describe('week: semana vacía', () => {
        const week = calculateWeek(emptyWeek(), SETTINGS);

        it('el objetivo es 40h y quedan 40h', () => {
            assert.equal(week.targetMinutes, H(40));
            assert.equal(week.remainingMinutes, H(40));
            assert.equal(week.workedMinutes, 0);
        });
        it('cada día tiene sus horas configuradas: 8, 9, 9, 8, 6', () => {
            assert.deepEqual(targetsOf(week), [H(8), H(9), H(9), H(8), H(6)]);
        });
        it('la semana no está completa y no hay horas extra todavía', () => {
            assert.isFalse(week.isComplete);
            assert.equal(week.extraMinutes, null);
        });
    });

    describe('week: ejemplo lunes 8h + martes 9h', () => {
        const days = emptyWeek();
        days[0] = workedDay(H(8));
        days[1] = workedDay(H(9));
        const week = calculateWeek(days, SETTINGS);

        it('llevas 17h trabajadas y faltan 23h', () => {
            assert.equal(week.workedMinutes, H(17));
            assert.equal(week.remainingMinutes, H(23));
        });
        it('miércoles 9h, jueves 8h y viernes 6h', () => {
            assert.deepEqual(targetsOf(week), [H(8), H(9), H(9), H(8), H(6)]);
        });
        it('lunes y martes cerrados con 0 horas extra', () => {
            assert.isTrue(week.days[0].isClosed);
            assert.equal(week.days[0].extraMinutes, 0);
            assert.equal(week.days[1].extraMinutes, 0);
        });
    });

    describe('week: reparto automático de diferencias', () => {
        it('si el lunes haces 7h 30min, martes, miércoles y jueves suben 10 min cada uno', () => {
            const days = emptyWeek();
            days[0] = workedDay(H(7) + 30);
            const week = calculateWeek(days, SETTINGS);
            assert.equal(week.days[0].extraMinutes, -30);
            assert.deepEqual(targetsOf(week), [H(8), H(9) + 10, H(9) + 10, H(8) + 10, H(6)]);
        });
        it('si el lunes haces 9h, el resto de lunes a jueves baja (el viernes no cambia)', () => {
            const days = emptyWeek();
            days[0] = workedDay(H(9));
            const week = calculateWeek(days, SETTINGS);
            assert.equal(week.days[0].extraMinutes, 60);
            assert.deepEqual(targetsOf(week), [H(8), H(9) - 20, H(9) - 20, H(8) - 20, H(6)]);
        });
        it('el día en curso (con entrada pero sin salida) recibe el objetivo repartido', () => {
            const days = emptyWeek();
            days[0] = workedDay(H(7));
            days[1] = { ...createEmptyDay(), entry: '08:30' };
            const week = calculateWeek(days, SETTINGS);
            // Falta 1h: se reparte entre martes, miércoles y jueves (+20 min cada uno).
            assert.equal(week.days[1].targetMinutes, H(9) + 20);
            assert.equal(formatTime(week.days[1].result.expectedExit), '18:35');
        });
        it('cambiar el viernes a 7h resta esa hora de lunes a jueves', () => {
            const days = emptyWeek();
            days[4] = { ...createEmptyDay(), targetOverrideMinutes: H(7) };
            const week = calculateWeek(days, SETTINGS);
            assert.deepEqual(targetsOf(week), [H(8) - 15, H(9) - 15, H(9) - 15, H(8) - 15, H(7)]);
        });
        it('un día con horas fijadas a mano no absorbe diferencias', () => {
            const days = emptyWeek();
            days[0] = workedDay(H(7));
            days[1] = { ...createEmptyDay(), targetOverrideMinutes: H(9) };
            const week = calculateWeek(days, SETTINGS);
            assert.deepEqual(targetsOf(week), [H(8), H(9), H(9) + 30, H(8) + 30, H(6)]);
        });
        it('con lunes a jueves cerrados, la diferencia no pasa al viernes', () => {
            const days = [workedDay(H(8)), workedDay(H(8)), workedDay(H(8)), workedDay(H(8)), createEmptyDay()];
            const week = calculateWeek(days, SETTINGS);
            assert.equal(week.days[4].targetMinutes, H(6));
            assert.equal(week.remainingMinutes, H(8));
        });
    });

    describe('week: festivos y vacaciones', () => {
        it('lunes festivo: objetivo 32h y el lunes queda a 0', () => {
            const days = emptyWeek();
            days[0].dayType = DAY_TYPES.HOLIDAY;
            const week = calculateWeek(days, SETTINGS);
            assert.equal(week.targetMinutes, H(32));
            assert.equal(week.absenceMinutes, H(8));
            assert.deepEqual(targetsOf(week), [0, H(9), H(9), H(8), H(6)]);
        });
        it('martes de vacaciones (día de 9h): resta 8h y la hora que falta se reparte', () => {
            const days = emptyWeek();
            days[1].dayType = DAY_TYPES.VACATION;
            const week = calculateWeek(days, SETTINGS);
            assert.equal(week.targetMinutes, H(32));
            assert.deepEqual(targetsOf(week), [H(8) + 20, 0, H(9) + 20, H(8) + 20, H(6)]);
        });
        it('medio día de vacaciones el lunes: resta 4h y el lunes queda en 4h', () => {
            const days = emptyWeek();
            days[0].dayType = DAY_TYPES.HALF_VACATION;
            const week = calculateWeek(days, SETTINGS);
            assert.equal(week.targetMinutes, H(36));
            assert.deepEqual(targetsOf(week), [H(4), H(9), H(9), H(8), H(6)]);
        });
        it('ausencia personalizada de 2h el jueves: el jueves queda en 6h', () => {
            const days = emptyWeek();
            days[3] = { ...createEmptyDay(), dayType: DAY_TYPES.CUSTOM, absenceMinutes: H(2) };
            const week = calculateWeek(days, SETTINGS);
            assert.equal(week.targetMinutes, H(38));
            assert.equal(week.days[3].targetMinutes, H(6));
        });
        it('viernes festivo: resta 8h y se descuentan 2h de lunes a jueves', () => {
            const days = emptyWeek();
            days[4].dayType = DAY_TYPES.HOLIDAY;
            const week = calculateWeek(days, SETTINGS);
            assert.equal(week.targetMinutes, H(32));
            assert.deepEqual(targetsOf(week), [H(7) + 30, H(8) + 30, H(8) + 30, H(7) + 30, 0]);
        });
        it('los fichajes de un día festivo se ignoran', () => {
            const days = emptyWeek();
            days[0] = { ...workedDay(H(8)), dayType: DAY_TYPES.HOLIDAY };
            const week = calculateWeek(days, SETTINGS);
            assert.equal(week.workedMinutes, 0);
            assert.equal(week.days[0].result, null);
        });
    });

    describe('week: horas extra semanales', () => {
        it('semana completa con 41h: +1h extra', () => {
            const days = [workedDay(H(8)), workedDay(H(9)), workedDay(H(9)), workedDay(H(8)), workedDay(H(7))];
            const week = calculateWeek(days, SETTINGS);
            assert.isTrue(week.isComplete);
            assert.equal(week.workedMinutes, H(41));
            assert.equal(week.extraMinutes, H(1));
            assert.equal(week.days[4].extraMinutes, H(1));
        });
        it('semana completa con 39h 30min: -30 min', () => {
            const days = [workedDay(H(8)), workedDay(H(9)), workedDay(H(9)), workedDay(H(7) + 30), workedDay(H(6))];
            const week = calculateWeek(days, SETTINGS);
            assert.equal(week.extraMinutes, -30);
        });
        it('el saldo acumulado suma las horas extra de los días cerrados', () => {
            const days = emptyWeek();
            days[0] = workedDay(H(8) + 30);
            days[1] = workedDay(H(9) + 15);
            const week = calculateWeek(days, SETTINGS);
            assert.equal(week.balanceMinutes, 45);
            assert.equal(week.extraMinutes, null);
        });
        it('semana con festivo: completa al cerrar los días laborables', () => {
            const days = [createEmptyDay(), workedDay(H(9)), workedDay(H(9)), workedDay(H(8)), workedDay(H(6))];
            days[0].dayType = DAY_TYPES.HOLIDAY;
            const week = calculateWeek(days, SETTINGS);
            assert.isTrue(week.isComplete);
            assert.equal(week.extraMinutes, 0);
        });
    });

    describe('week: objetivo semanal propio de una semana', () => {
        it('una semana de 35h reparte 5h menos entre lunes y jueves', () => {
            const week = calculateWeek(emptyWeek(), SETTINGS, { targetOverrideMinutes: H(35) });
            assert.equal(week.targetMinutes, H(35));
            assert.isTrue(week.hasTargetOverride);
            assert.deepEqual(targetsOf(week), [H(6) + 45, H(7) + 45, H(7) + 45, H(6) + 45, H(6)]);
        });
        it('las ausencias se restan también del objetivo propio', () => {
            const days = emptyWeek();
            days[0].dayType = DAY_TYPES.HOLIDAY;
            const week = calculateWeek(days, SETTINGS, { targetOverrideMinutes: H(35) });
            assert.equal(week.baseTargetMinutes, H(35));
            assert.equal(week.targetMinutes, H(27));
        });
        it('sin objetivo propio se usa el de la configuración', () => {
            const week = calculateWeek(emptyWeek(), SETTINGS, { targetOverrideMinutes: null });
            assert.equal(week.targetMinutes, H(40));
            assert.isFalse(week.hasTargetOverride);
        });
        it('si las horas por día no suman el objetivo, la diferencia se reparte', () => {
            const settings = { ...SETTINGS, weeklyTargetMinutes: H(38) };
            const week = calculateWeek(emptyWeek(), settings);
            assert.deepEqual(targetsOf(week), [H(7) + 30, H(8) + 30, H(8) + 30, H(7) + 30, H(6)]);
        });
    });

    describe('week: días con errores', () => {
        it('un día con errores no cuenta como cerrado', () => {
            const days = emptyWeek();
            days[0] = { ...createEmptyDay(), entry: '08:00', exit: '07:00' };
            const week = calculateWeek(days, SETTINGS);
            assert.isFalse(week.days[0].isClosed);
            assert.equal(week.workedMinutes, 0);
        });
    });
})(window.App, window.TestRunner);
