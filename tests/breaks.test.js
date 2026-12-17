/**
 * Pruebas de las pausas (además de la comida).
 */
(function (App, TestRunner) {
    'use strict';

    const { describe, it, assert } = TestRunner;
    const { calculateDay, ERRORS, WARNINGS } = App.logic.day;
    const { createEmptyDay, normalizeDay, isDayEmpty, calculateWeek } = App.logic.week;
    const { PUNCHES, getNextPunch, canStartBreak, applyPunch, undoPunch, canUndoPunch } = App.logic.punch;
    const { formatTime } = App.utils.time;

    const H = (hours) => hours * 60;

    const day8h = (fields) => calculateDay({ targetMinutes: H(8), lunchMinutes: 45, ...fields });

    describe('pausas: tiempo trabajado y salida prevista', () => {
        it('una pausa no cuenta como tiempo trabajado', () => {
            const result = day8h({
                entry: '08:00', lunchStart: '14:00', lunchEnd: '14:45', exit: '17:00',
                breaks: [{ start: '10:00', end: '10:15' }],
            });
            assert.equal(result.workedMinutes, H(8), '9h − 45min de comida − 15min de pausa');
            assert.equal(result.breakMinutes, 15);
            assert.equal(result.extraMinutes, 0);
        });

        it('la pausa retrasa la salida prevista', () => {
            const result = day8h({ entry: '08:00', breaks: [{ start: '10:00', end: '10:15' }] });
            assert.equal(formatTime(result.expectedExit), '17:00', '16:45 sin pausa + 15min');
        });

        it('una pausa después de completar el objetivo no cambia la salida prevista', () => {
            const result = calculateDay({ targetMinutes: H(4), entry: '08:00', breaks: [{ start: '13:00', end: '13:15' }] });
            assert.equal(formatTime(result.expectedExit), '12:00');
        });

        it('si la comida prevista cae dentro de una pausa, se prevé al terminarla', () => {
            const result = day8h({ entry: '08:00', breaks: [{ start: '13:50', end: '14:20' }] });
            assert.equal(formatTime(result.lunch.start), '14:20');
            assert.equal(formatTime(result.lunch.end), '15:05');
            assert.equal(formatTime(result.expectedExit), '17:15', '5h50 + pausa y comida + 2h10');
        });

        it('se pueden tener varias pausas', () => {
            const result = day8h({
                entry: '08:00', lunchStart: '14:00', lunchEnd: '14:45', exit: '17:15',
                breaks: [{ start: '10:00', end: '10:10' }, { start: '16:00', end: '16:05' }],
            });
            assert.equal(result.breakMinutes, 15);
            assert.equal(result.workedMinutes, H(8) + 15);
        });

        it('se ignoran las filas de pausa vacías', () => {
            const result = day8h({ entry: '08:00', breaks: [{ start: '', end: '' }] });
            assert.equal(result.errors.length, 0);
            assert.equal(result.breakMinutes, 0);
            assert.equal(formatTime(result.expectedExit), '16:45');
        });
    });

    describe('pausas: regla de 6h seguidas y avisos', () => {
        it('una pausa corta el tramo de 6h seguidas', () => {
            const withoutBreak = calculateDay({ targetMinutes: H(6), entry: '08:00', exit: '15:00' });
            const withBreak = calculateDay({
                targetMinutes: H(6), entry: '08:00', exit: '15:00', breaks: [{ start: '11:00', end: '11:15' }],
            });
            assert.isTrue(withoutBreak.warnings.includes(WARNINGS.CONTINUOUS_WORK_EXCEEDED));
            assert.isFalse(withBreak.warnings.includes(WARNINGS.CONTINUOUS_WORK_EXCEEDED));
        });

        it('avisa de que la pausa no es la comida si la comida es obligatoria y aún no se ha comido', () => {
            const result = day8h({ entry: '08:00', breaks: [{ start: '10:00', end: '10:15' }] });
            assert.isTrue(result.warnings.includes(WARNINGS.BREAK_IS_NOT_LUNCH));
        });

        it('no avisa si ya se ha salido a comer', () => {
            const result = day8h({ entry: '08:00', lunchStart: '13:00', breaks: [{ start: '10:00', end: '10:15' }] });
            assert.isFalse(result.warnings.includes(WARNINGS.BREAK_IS_NOT_LUNCH));
        });

        it('no avisa en un día sin comida obligatoria', () => {
            const result = calculateDay({ targetMinutes: H(6), entry: '08:00', breaks: [{ start: '10:00', end: '10:15' }] });
            assert.isFalse(result.warnings.includes(WARNINGS.BREAK_IS_NOT_LUNCH));
        });

        it('una pausa en curso no se descuenta todavía y lo avisa', () => {
            const result = day8h({ entry: '08:00', breaks: [{ start: '10:00', end: '' }] });
            assert.isTrue(result.hasOpenBreak);
            assert.equal(result.breakMinutes, 0);
            assert.equal(formatTime(result.expectedExit), '16:45');
            assert.isTrue(result.warnings.includes(WARNINGS.BREAK_IN_PROGRESS));
        });
    });

    describe('pausas: errores', () => {
        const errorsOf = (fields) => day8h({ entry: '08:00', ...fields }).errors;

        it('la pausa debe empezar después de la entrada', () => {
            assert.isTrue(errorsOf({ breaks: [{ start: '07:30', end: '07:45' }] }).includes(ERRORS.BREAK_START_NOT_AFTER_ENTRY));
        });
        it('el fin debe ser posterior al inicio', () => {
            assert.isTrue(errorsOf({ breaks: [{ start: '10:15', end: '10:00' }] }).includes(ERRORS.BREAK_END_NOT_AFTER_START));
        });
        it('fin sin inicio', () => {
            assert.isTrue(errorsOf({ breaks: [{ start: '', end: '10:00' }] }).includes(ERRORS.BREAK_END_WITHOUT_START));
        });
        it('no puede solaparse con la comida', () => {
            const errors = errorsOf({ lunchStart: '14:00', lunchEnd: '14:45', breaks: [{ start: '14:30', end: '15:00' }] });
            assert.isTrue(errors.includes(ERRORS.BREAK_OVERLAPS_LUNCH));
        });
        it('no puede empezar mientras se está comiendo', () => {
            assert.isTrue(errorsOf({ lunchStart: '14:00', breaks: [{ start: '14:10', end: '' }] })
                .includes(ERRORS.BREAK_OVERLAPS_LUNCH));
        });
        it('dos pausas no pueden solaparse', () => {
            const errors = errorsOf({ breaks: [{ start: '10:00', end: '10:30' }, { start: '10:15', end: '10:45' }] });
            assert.isTrue(errors.includes(ERRORS.BREAKS_OVERLAP));
        });
        it('con la salida fichada no puede quedar una pausa sin terminar', () => {
            assert.isTrue(errorsOf({ exit: '16:00', breaks: [{ start: '10:00', end: '' }] }).includes(ERRORS.BREAK_NOT_FINISHED));
        });
        it('la pausa debe terminar antes de la salida', () => {
            assert.isTrue(errorsOf({ exit: '12:00', breaks: [{ start: '11:50', end: '12:10' }] }).includes(ERRORS.BREAK_AFTER_EXIT));
        });
        it('una hora de pausa con formato incorrecto', () => {
            assert.isTrue(errorsOf({ breaks: [{ start: '25:00', end: '' }] }).includes(ERRORS.INVALID_TIME));
        });
    });

    describe('pausas: guardado y semana', () => {
        it('un día vacío no tiene pausas y los datos antiguos sin pausas se cargan bien', () => {
            assert.deepEqual(createEmptyDay().breaks, []);
            assert.deepEqual(normalizeDay({ entry: '08:00' }).breaks, []);
        });

        it('normalizeDay conserva las pausas y descarta lo que no son pausas', () => {
            const day = normalizeDay({ breaks: [{ start: ' 10:00 ', end: '10:15' }, 'basura', null, { start: 3 }] });
            assert.deepEqual(day.breaks, [{ start: '10:00', end: '10:15' }, { start: '', end: '' }]);
        });

        it('un día con una pausa no está vacío; con una fila vacía sí', () => {
            assert.isFalse(isDayEmpty({ ...createEmptyDay(), breaks: [{ start: '10:00', end: '' }] }));
            assert.isTrue(isDayEmpty({ ...createEmptyDay(), breaks: [{ start: '', end: '' }] }));
        });

        it('la semana descuenta las pausas de lo trabajado', () => {
            const settings = { weeklyTargetMinutes: H(40), dailyTargetMinutes: [H(8), H(9), H(9), H(8), H(6)], defaultLunchMinutes: 45 };
            const days = [0, 1, 2, 3, 4].map(() => createEmptyDay());
            days[0] = {
                ...createEmptyDay(), entry: '08:00', lunchStart: '14:00', lunchEnd: '14:45', exit: '17:00',
                breaks: [{ start: '10:00', end: '10:15' }],
            };
            const week = calculateWeek(days, settings);
            assert.equal(week.workedMinutes, H(8));
            assert.equal(week.days[0].extraMinutes, 0);
        });
    });

    describe('pausas: fichaje rápido', () => {
        const working = { ...createEmptyDay(), entry: '08:00' };

        it('se puede iniciar una pausa mientras se trabaja', () => {
            assert.isTrue(canStartBreak(working));
        });

        it('no antes de entrar, ni comiendo, ni tras salir, ni con otra pausa en curso', () => {
            assert.isFalse(canStartBreak(createEmptyDay()));
            assert.isFalse(canStartBreak({ ...working, lunchStart: '14:00' }));
            assert.isFalse(canStartBreak({ ...working, exit: '15:00' }));
            assert.isFalse(canStartBreak({ ...working, breaks: [{ start: '10:00', end: '' }] }));
        });

        it('tras volver de comer se puede volver a pausar', () => {
            assert.isTrue(canStartBreak({ ...working, lunchStart: '14:00', lunchEnd: '14:45' }));
        });

        it('con una pausa en curso lo siguiente es terminarla, y luego sigue el orden', () => {
            const started = applyPunch(working, PUNCHES.BREAK_START, '10:00');
            assert.deepEqual(started.breaks, [{ start: '10:00', end: '' }]);
            assert.equal(getNextPunch(started), PUNCHES.BREAK_END);

            const finished = applyPunch(started, PUNCHES.BREAK_END, '10:15');
            assert.deepEqual(finished.breaks, [{ start: '10:00', end: '10:15' }]);
            assert.equal(getNextPunch(finished), PUNCHES.LUNCH_START);
        });

        it('deshacer el inicio quita la pausa; deshacer el fin la deja en curso', () => {
            const started = applyPunch(working, PUNCHES.BREAK_START, '10:00');
            assert.deepEqual(undoPunch(started, PUNCHES.BREAK_START, '10:00').breaks, []);

            const finished = applyPunch(started, PUNCHES.BREAK_END, '10:15');
            assert.deepEqual(undoPunch(finished, PUNCHES.BREAK_END, '10:15').breaks, [{ start: '10:00', end: '' }]);
        });

        it('no se deshace el inicio de una pausa que ya se ha terminado', () => {
            const finished = { ...working, breaks: [{ start: '10:00', end: '10:15' }] };
            assert.isFalse(canUndoPunch(finished, PUNCHES.BREAK_START, '10:00'));
        });
    });
})(window.App, window.TestRunner);
