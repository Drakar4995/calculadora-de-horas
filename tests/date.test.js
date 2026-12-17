(function (App, TestRunner) {
    'use strict';

    const { describe, it, assert } = TestRunner;
    const date = App.utils.date;

    // Fechas de referencia (mes 11 = diciembre, los meses de Date empiezan en 0).
    const MONDAY = new Date(2026, 11, 14);
    const WEDNESDAY = new Date(2026, 11, 16, 15, 45); // con hora, para comprobar que se ignora
    const FRIDAY = new Date(2026, 11, 18);
    const SUNDAY = new Date(2026, 11, 20);

    describe('date.toISODate / parseISODate', () => {
        it('convierte una fecha en "YYYY-MM-DD" en hora local', () => {
            assert.equal(date.toISODate(WEDNESDAY), '2026-12-16');
        });
        it('rellena con ceros mes y día', () => {
            assert.equal(date.toISODate(new Date(2027, 0, 5)), '2027-01-05');
        });
        it('interpreta "2026-12-14" como el 14/12/2026 a las 00:00', () => {
            assert.deepEqual(date.parseISODate('2026-12-14'), MONDAY);
        });
        it('devuelve null con fechas inexistentes o mal formadas', () => {
            assert.equal(date.parseISODate('2026-02-30'), null);
            assert.equal(date.parseISODate('14/12/2026'), null);
            assert.equal(date.parseISODate(''), null);
        });
    });

    describe('date.addDays', () => {
        it('suma días sin modificar la fecha original', () => {
            const original = new Date(2026, 11, 14);
            assert.deepEqual(date.addDays(original, 2), new Date(2026, 11, 16));
            assert.deepEqual(original, new Date(2026, 11, 14));
        });
        it('cambia de mes y de año correctamente', () => {
            assert.deepEqual(date.addDays(new Date(2026, 11, 31), 1), new Date(2027, 0, 1));
        });
        it('admite días negativos', () => {
            assert.deepEqual(date.addDays(MONDAY, -7), new Date(2026, 11, 7));
        });
        it('no se descuadra con el cambio de horario de verano (29/03/2026)', () => {
            assert.deepEqual(date.addDays(new Date(2026, 2, 28), 2), new Date(2026, 2, 30));
        });
    });

    describe('date.getWeekdayIndex', () => {
        it('lunes = 0, miércoles = 2, viernes = 4, domingo = 6', () => {
            assert.equal(date.getWeekdayIndex(MONDAY), 0);
            assert.equal(date.getWeekdayIndex(WEDNESDAY), 2);
            assert.equal(date.getWeekdayIndex(FRIDAY), 4);
            assert.equal(date.getWeekdayIndex(SUNDAY), 6);
        });
    });

    describe('date.getMonday / getWeekKey', () => {
        it('el lunes de un miércoles es el lunes anterior a las 00:00', () => {
            assert.deepEqual(date.getMonday(WEDNESDAY), MONDAY);
        });
        it('el lunes de un lunes es el mismo día', () => {
            assert.deepEqual(date.getMonday(MONDAY), MONDAY);
        });
        it('el domingo pertenece a la semana que empezó el lunes anterior', () => {
            assert.deepEqual(date.getMonday(SUNDAY), MONDAY);
        });
        it('funciona en semanas que cruzan de año', () => {
            assert.deepEqual(date.getMonday(new Date(2027, 0, 1)), new Date(2026, 11, 28));
        });
        it('la clave de la semana es el lunes en "YYYY-MM-DD"', () => {
            assert.equal(date.getWeekKey(FRIDAY), '2026-12-14');
        });
    });

    describe('date.getWorkingDays', () => {
        it('devuelve de lunes a viernes de la semana', () => {
            const keys = date.getWorkingDays(WEDNESDAY).map(date.toISODate);
            assert.deepEqual(keys, ['2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18']);
        });
    });

    describe('date.isSameDay', () => {
        it('ignora la hora al comparar', () => {
            assert.isTrue(date.isSameDay(WEDNESDAY, new Date(2026, 11, 16)));
            assert.isFalse(date.isSameDay(MONDAY, FRIDAY));
        });
    });

    describe('date.formatos en español', () => {
        it('nombre del día', () => {
            assert.equal(date.formatWeekdayName(MONDAY), 'lunes');
            assert.equal(date.formatWeekdayName(FRIDAY), 'viernes');
        });
        it('fecha larga', () => {
            assert.equal(date.formatLongDate(MONDAY), '14 de diciembre de 2026');
        });
        it('rango de la semana dentro del mismo mes', () => {
            assert.equal(date.formatWeekRange(WEDNESDAY), '14 – 18 de diciembre de 2026');
        });
        it('rango de la semana que cambia de mes', () => {
            assert.equal(date.formatWeekRange(new Date(2026, 10, 30)), '30 de noviembre – 4 de diciembre de 2026');
        });
        it('rango de la semana que cambia de año', () => {
            assert.equal(date.formatWeekRange(new Date(2026, 11, 30)),
                '28 de diciembre de 2026 – 1 de enero de 2027');
        });
    });
})(window.App, window.TestRunner);
