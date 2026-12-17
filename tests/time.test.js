(function (App, TestRunner) {
    'use strict';

    const { describe, it, assert } = TestRunner;
    const time = App.utils.time;

    describe('time.parseTime', () => {
        it('convierte "08:30" en 510 minutos', () => {
            assert.equal(time.parseTime('08:30'), 510);
        });
        it('acepta una sola cifra en la hora ("8:30")', () => {
            assert.equal(time.parseTime('8:30'), 510);
        });
        it('convierte los extremos "00:00" y "23:59"', () => {
            assert.equal(time.parseTime('00:00'), 0);
            assert.equal(time.parseTime('23:59'), 1439);
        });
        it('ignora espacios alrededor', () => {
            assert.equal(time.parseTime(' 14:30 '), 870);
        });
        it('devuelve null con horas no válidas', () => {
            assert.equal(time.parseTime('24:00'), null);
            assert.equal(time.parseTime('12:60'), null);
            assert.equal(time.parseTime('abc'), null);
            assert.equal(time.parseTime(''), null);
            assert.equal(time.parseTime(null), null);
            assert.equal(time.parseTime(undefined), null);
        });
    });

    describe('time.isValidTime', () => {
        it('distingue horas válidas de no válidas', () => {
            assert.isTrue(time.isValidTime('15:15'));
            assert.isFalse(time.isValidTime('25:00'));
        });
    });

    describe('time.formatTime', () => {
        it('convierte 510 minutos en "08:30"', () => {
            assert.equal(time.formatTime(510), '08:30');
        });
        it('convierte 1035 minutos en "17:15"', () => {
            assert.equal(time.formatTime(1035), '17:15');
        });
        it('vuelve a empezar al pasar de medianoche', () => {
            assert.equal(time.formatTime(1500), '01:00');
        });
        it('devuelve cadena vacía si no es un número', () => {
            assert.equal(time.formatTime(null), '');
            assert.equal(time.formatTime(NaN), '');
        });
        it('es la inversa de parseTime', () => {
            assert.equal(time.formatTime(time.parseTime('09:05')), '09:05');
        });
    });

    describe('time.formatDuration', () => {
        it('horas y minutos: 510 → "8h 30min"', () => {
            assert.equal(time.formatDuration(510), '8h 30min');
        });
        it('solo horas: 480 → "8h"', () => {
            assert.equal(time.formatDuration(480), '8h');
        });
        it('solo minutos: 45 → "45min"', () => {
            assert.equal(time.formatDuration(45), '45min');
        });
        it('cero: 0 → "0h"', () => {
            assert.equal(time.formatDuration(0), '0h');
        });
        it('negativo: -75 → "-1h 15min"', () => {
            assert.equal(time.formatDuration(-75), '-1h 15min');
        });
        it('con showSign añade "+" a los positivos', () => {
            assert.equal(time.formatDuration(90, { showSign: true }), '+1h 30min');
            assert.equal(time.formatDuration(-30, { showSign: true }), '-30min');
            assert.equal(time.formatDuration(0, { showSign: true }), '0h');
        });
    });

    describe('time.formatDurationInput', () => {
        it('formato editable "H:MM"', () => {
            assert.equal(time.formatDurationInput(480), '8:00');
            assert.equal(time.formatDurationInput(510), '8:30');
            assert.equal(time.formatDurationInput(2400), '40:00');
            assert.equal(time.formatDurationInput(45), '0:45');
        });
        it('devuelve cadena vacía con valores no válidos', () => {
            assert.equal(time.formatDurationInput(-5), '');
            assert.equal(time.formatDurationInput(null), '');
        });
        it('es la inversa de parseDuration', () => {
            assert.equal(time.parseDuration(time.formatDurationInput(555)), 555);
        });
    });

    describe('time.parseDuration', () => {
        it('formato reloj: "8:30" → 510', () => {
            assert.equal(time.parseDuration('8:30'), 510);
        });
        it('decimal con punto o coma: "8.5" y "8,5" → 510', () => {
            assert.equal(time.parseDuration('8.5'), 510);
            assert.equal(time.parseDuration('8,5'), 510);
        });
        it('horas enteras: "4" → 240', () => {
            assert.equal(time.parseDuration('4'), 240);
        });
        it('acepta números: 6 → 360', () => {
            assert.equal(time.parseDuration(6), 360);
        });
        it('devuelve null con valores no válidos o negativos', () => {
            assert.equal(time.parseDuration('abc'), null);
            assert.equal(time.parseDuration('-2'), null);
            assert.equal(time.parseDuration(-2), null);
            assert.equal(time.parseDuration('8:75'), null);
            assert.equal(time.parseDuration(''), null);
        });
    });

    describe('time.hoursToMinutes / minutesToHours', () => {
        it('convierte en ambos sentidos', () => {
            assert.equal(time.hoursToMinutes(8), 480);
            assert.equal(time.hoursToMinutes(0.75), 45);
            assert.equal(time.minutesToHours(510), 8.5);
        });
    });

    describe('time.diffTimes', () => {
        it('de 08:30 a 14:30 hay 360 minutos (6h)', () => {
            assert.equal(time.diffTimes('08:30', '14:30'), 360);
        });
        it('devuelve negativo si la hora final es anterior', () => {
            assert.equal(time.diffTimes('15:00', '14:15'), -45);
        });
        it('devuelve null si alguna hora no es válida', () => {
            assert.equal(time.diffTimes('08:30', ''), null);
        });
    });
})(window.App, window.TestRunner);
