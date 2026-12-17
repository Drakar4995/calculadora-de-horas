(function (App, TestRunner) {
    'use strict';

    const { describe, it, assert } = TestRunner;
    const { calculateDay, isLunchRequired, ERRORS, WARNINGS } = App.logic.day;
    const { formatTime } = App.utils.time;

    const H = (hours) => hours * 60;

    describe('day.isLunchRequired', () => {
        it('no es obligatoria con 6h o menos', () => {
            assert.isFalse(isLunchRequired(H(6)));
            assert.isFalse(isLunchRequired(H(4)));
        });
        it('es obligatoria con más de 6h', () => {
            assert.isTrue(isLunchRequired(H(6) + 1));
            assert.isTrue(isLunchRequired(H(8)));
        });
    });

    describe('day: ejemplo 8h entrando a las 08:30', () => {
        const result = calculateDay({ targetMinutes: H(8), entry: '08:30' });

        it('la hora límite para salir a comer es las 14:30', () => {
            assert.equal(formatTime(result.latestLunchStart), '14:30');
        });
        it('propone comer de 14:30 a 15:15 (45 min)', () => {
            assert.equal(formatTime(result.lunch.start), '14:30');
            assert.equal(formatTime(result.lunch.end), '15:15');
            assert.equal(result.lunch.duration, 45);
            assert.isTrue(result.lunch.isStartPlanned);
            assert.isTrue(result.lunch.isEndPlanned);
        });
        it('la salida prevista es las 17:15', () => {
            assert.equal(formatTime(result.expectedExit), '17:15');
        });
        it('sin salida fichada no hay horas trabajadas ni extra', () => {
            assert.equal(result.workedMinutes, null);
            assert.equal(result.extraMinutes, null);
        });
        it('no hay errores ni avisos', () => {
            assert.deepEqual(result.errors, []);
            assert.deepEqual(result.warnings, []);
        });
    });

    describe('day: comida modificada', () => {
        it('alargar la comida hasta las 15:30 retrasa la salida a las 17:30', () => {
            const result = calculateDay({
                targetMinutes: H(8), entry: '08:30', lunchStart: '14:30', lunchEnd: '15:30',
            });
            assert.equal(result.lunch.duration, 60);
            assert.equal(formatTime(result.expectedExit), '17:30');
        });
        it('salir antes a comer (13:00) mantiene 45 min y la salida a las 17:15', () => {
            const result = calculateDay({ targetMinutes: H(8), entry: '08:30', lunchStart: '13:00' });
            assert.equal(formatTime(result.lunch.end), '13:45');
            assert.isFalse(result.lunch.isStartPlanned);
            assert.isTrue(result.lunch.isEndPlanned);
            assert.equal(formatTime(result.expectedExit), '17:15');
        });
        it('una comida de 15 min ese día adelanta la salida a las 16:45', () => {
            const result = calculateDay({ targetMinutes: H(8), entry: '08:30', lunchMinutes: 15 });
            assert.equal(formatTime(result.expectedExit), '16:45');
        });
        it('día de 9h: comida 14:30-15:15 y salida a las 18:15', () => {
            const result = calculateDay({ targetMinutes: H(9), entry: '08:30' });
            assert.equal(formatTime(result.expectedExit), '18:15');
        });
    });

    describe('day: viernes y días de 6h o menos', () => {
        it('6h entrando a las 08:00: sin comida y salida a las 14:00', () => {
            const result = calculateDay({ targetMinutes: H(6), entry: '08:00' });
            assert.isFalse(result.lunchRequired);
            assert.equal(result.lunch, null);
            assert.equal(result.latestLunchStart, null);
            assert.equal(formatTime(result.expectedExit), '14:00');
        });
        it('7h el viernes: la comida pasa a ser obligatoria (salida 15:45)', () => {
            const result = calculateDay({ targetMinutes: H(7), entry: '08:00' });
            assert.isTrue(result.lunchRequired);
            assert.equal(formatTime(result.expectedExit), '15:45');
        });
        it('si fichas comida en un día de 6h, se descuenta igualmente', () => {
            const result = calculateDay({
                targetMinutes: H(6), entry: '08:00', lunchStart: '12:00', lunchEnd: '12:30',
            });
            assert.equal(formatTime(result.expectedExit), '14:30');
        });
    });

    describe('day: salida real y horas extra', () => {
        const base = { targetMinutes: H(8), entry: '08:30', lunchStart: '14:30', lunchEnd: '15:15' };

        it('salir a las 17:15 → 8h trabajadas y 0 extra', () => {
            const result = calculateDay({ ...base, exit: '17:15' });
            assert.equal(result.workedMinutes, H(8));
            assert.equal(result.extraMinutes, 0);
        });
        it('salir a las 17:45 → 8h 30min trabajadas y +30 min extra', () => {
            const result = calculateDay({ ...base, exit: '17:45' });
            assert.equal(result.workedMinutes, H(8) + 30);
            assert.equal(result.extraMinutes, 30);
        });
        it('salir a las 17:00 → déficit de -15 min', () => {
            const result = calculateDay({ ...base, exit: '17:00' });
            assert.equal(result.extraMinutes, -15);
        });
        it('viernes de 6h saliendo a las 14:30 → +30 min extra', () => {
            const result = calculateDay({ targetMinutes: H(6), entry: '08:00', exit: '14:30' });
            assert.equal(result.extraMinutes, 30);
        });
    });

    describe('day: comida sin fichar con salida real', () => {
        it('descuenta la comida prevista y avisa', () => {
            const result = calculateDay({ targetMinutes: H(8), entry: '08:30', exit: '17:15' });
            assert.equal(result.workedMinutes, H(8));
            assert.isTrue(result.warnings.includes(WARNINGS.LUNCH_NOT_REGISTERED));
        });
        it('si sales antes de la hora de comer, no descuenta comida ni avisa', () => {
            const result = calculateDay({ targetMinutes: H(8), entry: '08:30', exit: '12:30' });
            assert.equal(result.workedMinutes, H(4));
            assert.equal(result.extraMinutes, -H(4));
            assert.deepEqual(result.warnings, []);
        });
    });

    describe('day: aviso de más de 6h seguidas', () => {
        it('salir a comer a las 15:00 (6h 30min después de entrar) avisa', () => {
            const result = calculateDay({ targetMinutes: H(8), entry: '08:30', lunchStart: '15:00' });
            assert.isTrue(result.warnings.includes(WARNINGS.CONTINUOUS_WORK_EXCEEDED));
        });
        it('comer muy pronto (10:00) deja más de 6h seguidas por la tarde y avisa', () => {
            const result = calculateDay({ targetMinutes: H(8), entry: '08:30', lunchStart: '10:00' });
            assert.isTrue(result.warnings.includes(WARNINGS.CONTINUOUS_WORK_EXCEEDED));
        });
        it('salir más de 6h después del regreso de comer avisa', () => {
            const result = calculateDay({
                targetMinutes: H(8), entry: '08:30', lunchStart: '12:00', lunchEnd: '12:45', exit: '19:00',
            });
            assert.isTrue(result.warnings.includes(WARNINGS.CONTINUOUS_WORK_EXCEEDED));
        });
        it('exactamente 6h seguidas no avisa', () => {
            const result = calculateDay({ targetMinutes: H(6), entry: '08:00' });
            assert.deepEqual(result.warnings, []);
        });
    });

    describe('day: validaciones', () => {
        it('sin entrada no calcula nada ni da error', () => {
            const result = calculateDay({ targetMinutes: H(8) });
            assert.equal(result.expectedExit, null);
            assert.deepEqual(result.errors, []);
            assert.isTrue(result.lunchRequired);
        });
        it('hora con formato incorrecto', () => {
            const result = calculateDay({ targetMinutes: H(8), entry: '8h30' });
            assert.deepEqual(result.errors, [ERRORS.INVALID_TIME]);
        });
        it('salida a comer antes de la entrada', () => {
            const result = calculateDay({ targetMinutes: H(8), entry: '08:30', lunchStart: '08:00' });
            assert.deepEqual(result.errors, [ERRORS.LUNCH_START_NOT_AFTER_ENTRY]);
        });
        it('regreso de comer sin salida a comer', () => {
            const result = calculateDay({ targetMinutes: H(8), entry: '08:30', lunchEnd: '15:00' });
            assert.deepEqual(result.errors, [ERRORS.LUNCH_END_WITHOUT_START]);
        });
        it('regreso de comer antes de la salida a comer', () => {
            const result = calculateDay({
                targetMinutes: H(8), entry: '08:30', lunchStart: '14:30', lunchEnd: '14:00',
            });
            assert.deepEqual(result.errors, [ERRORS.LUNCH_END_NOT_AFTER_START]);
        });
        it('salida antes de la entrada', () => {
            const result = calculateDay({ targetMinutes: H(8), entry: '08:30', exit: '07:00' });
            assert.deepEqual(result.errors, [ERRORS.EXIT_NOT_AFTER_ENTRY]);
        });
        it('salida durante la comida fichada', () => {
            const result = calculateDay({
                targetMinutes: H(8), entry: '08:30', lunchStart: '14:30', lunchEnd: '15:15', exit: '15:00',
            });
            assert.deepEqual(result.errors, [ERRORS.EXIT_NOT_AFTER_LUNCH]);
        });
        it('con errores no se calcula la salida', () => {
            const result = calculateDay({ targetMinutes: H(8), entry: '08:30', exit: '07:00' });
            assert.equal(result.expectedExit, null);
            assert.equal(result.workedMinutes, null);
        });
    });
})(window.App, window.TestRunner);
