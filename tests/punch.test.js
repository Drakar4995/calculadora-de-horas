/**
 * Pruebas del fichaje rápido.
 */
(function (App, TestRunner) {
    'use strict';

    const { describe, it, assert } = TestRunner;
    const { PUNCHES, getNextPunch, canSkipLunch, formatNow, applyPunch, undoPunch } = App.logic.punch;
    const { createEmptyDay } = App.logic.week;

    const day = (times) => ({ ...createEmptyDay(), ...times });

    describe('punch.getNextPunch', () => {
        it('día vacío: toca la entrada', () => {
            assert.equal(getNextPunch(createEmptyDay()), PUNCHES.ENTRY);
        });

        it('sigue el orden entrada → salida a comer → regreso → salida', () => {
            assert.equal(getNextPunch(day({ entry: '08:00' })), PUNCHES.LUNCH_START);
            assert.equal(getNextPunch(day({ entry: '08:00', lunchStart: '14:00' })), PUNCHES.LUNCH_END);
            assert.equal(getNextPunch(day({ entry: '08:00', lunchStart: '14:00', lunchEnd: '14:45' })), PUNCHES.EXIT);
        });

        it('con la salida fichada el día está terminado, aunque no haya comida', () => {
            assert.equal(getNextPunch(day({ entry: '08:00', exit: '14:00' })), null);
            assert.equal(getNextPunch(day({ entry: '08:00', lunchStart: '14:00', lunchEnd: '14:45', exit: '17:30' })), null);
        });

        it('si falta un fichaje anterior (editado a mano), pide ese primero', () => {
            assert.equal(getNextPunch(day({ lunchStart: '14:00' })), PUNCHES.ENTRY);
        });
    });

    describe('punch.canSkipLunch', () => {
        it('se puede saltar la comida si no es obligatoria y toca salir a comer', () => {
            assert.isTrue(canSkipLunch(day({ entry: '08:00' }), false));
        });

        it('no se puede si la comida es obligatoria', () => {
            assert.isFalse(canSkipLunch(day({ entry: '08:00' }), true));
        });

        it('no se ofrece si aún no hay entrada o ya se salió a comer', () => {
            assert.isFalse(canSkipLunch(createEmptyDay(), false));
            assert.isFalse(canSkipLunch(day({ entry: '08:00', lunchStart: '14:00' }), false));
        });
    });

    describe('punch.formatNow', () => {
        it('da la hora sin segundos y con ceros', () => {
            assert.equal(formatNow(new Date(2026, 11, 17, 8, 5, 59)), '08:05');
            assert.equal(formatNow(new Date(2026, 11, 17, 17, 30, 0)), '17:30');
        });
    });

    describe('punch.applyPunch / undoPunch', () => {
        it('applyPunch rellena el campo sin modificar el original', () => {
            const original = createEmptyDay();
            const result = applyPunch(original, PUNCHES.ENTRY, '08:03');
            assert.equal(result.entry, '08:03');
            assert.equal(original.entry, '');
        });

        it('undoPunch borra el fichaje si la hora no ha cambiado', () => {
            const result = undoPunch(day({ entry: '08:03' }), PUNCHES.ENTRY, '08:03');
            assert.equal(result.entry, '');
        });

        it('undoPunch no toca una hora cambiada a mano después', () => {
            assert.equal(undoPunch(day({ entry: '08:00' }), PUNCHES.ENTRY, '08:03'), null);
        });
    });
})(window.App, window.TestRunner);
