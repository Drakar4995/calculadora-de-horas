(function (App, TestRunner) {
    'use strict';

    const { describe, it, assert } = TestRunner;
    const { createBackup, parseBackup, summarizeImport, isWeekKey, ERRORS } = App.logic.backup;
    const { buildWeeksCsv, escapeCell, formatDecimalHours, HEADERS } = App.logic.csv;
    const { createEmptyDay, createEmptyWeek, DAY_TYPES } = App.logic.week;
    const { DEFAULT_SETTINGS } = App.logic.settings;

    const H = (hours) => hours * 60;
    const WEEK = '2026-12-14';

    function sampleWeek() {
        const week = createEmptyWeek();
        week.days[0] = { ...createEmptyDay(), entry: '08:30', lunchStart: '14:30', lunchEnd: '15:15', exit: '17:45' };
        week.days[3] = { ...createEmptyDay(), dayType: DAY_TYPES.VACATION };
        return week;
    }

    function backupText(overrides) {
        const backup = createBackup({
            settings: DEFAULT_SETTINGS,
            weeks: { [WEEK]: sampleWeek() },
            exportedAt: new Date(2026, 11, 16, 20, 0),
        });
        return JSON.stringify({ ...backup, ...overrides });
    }

    describe('backup.isWeekKey', () => {
        it('acepta lunes en formato "YYYY-MM-DD"', () => {
            assert.isTrue(isWeekKey('2026-12-14'));
        });
        it('rechaza otros días, fechas inexistentes y otros formatos', () => {
            assert.isFalse(isWeekKey('2026-12-16'));
            assert.isFalse(isWeekKey('2026-02-30'));
            assert.isFalse(isWeekKey('14/12/2026'));
        });
    });

    describe('backup.createBackup / parseBackup', () => {
        it('la copia identifica la aplicación y su versión', () => {
            const backup = JSON.parse(backupText());
            assert.equal(backup.app, 'calculadora-horas');
            assert.equal(backup.version, 1);
        });
        it('exportar e importar devuelve los mismos datos', () => {
            const { backup, error } = parseBackup(backupText());
            assert.equal(error, null);
            assert.deepEqual(backup.settings, DEFAULT_SETTINGS);
            assert.deepEqual(backup.weeks[WEEK], sampleWeek());
        });
        it('rechaza un archivo que no es JSON', () => {
            assert.equal(parseBackup('hola').error, ERRORS.NOT_JSON);
        });
        it('rechaza un JSON de otra aplicación', () => {
            assert.equal(parseBackup('{"weeks":{}}').error, ERRORS.WRONG_APP);
        });
        it('rechaza una copia de una versión más reciente', () => {
            assert.equal(parseBackup(backupText({ version: 99 })).error, ERRORS.NEWER_VERSION);
        });
        it('rechaza una copia sin datos', () => {
            assert.equal(parseBackup(backupText({ settings: null, weeks: {} })).error, ERRORS.NO_DATA);
        });
        it('descarta claves de semana no válidas y semanas vacías', () => {
            const weeks = { '2026-12-16': sampleWeek(), 'basura': sampleWeek(), '2026-12-21': createEmptyWeek() };
            const { backup } = parseBackup(backupText({ weeks }));
            assert.deepEqual(Object.keys(backup.weeks), []);
        });
        it('limpia los datos no válidos de la copia', () => {
            const weeks = { [WEEK]: { days: [{ dayType: 'inventado', entry: '08:00' }] } };
            const { backup } = parseBackup(backupText({ weeks, settings: { defaultLunchMinutes: -1 } }));
            assert.equal(backup.weeks[WEEK].days[0].dayType, DAY_TYPES.WORK);
            assert.equal(backup.settings.defaultLunchMinutes, 45);
        });
    });

    describe('backup.summarizeImport', () => {
        it('cuenta semanas nuevas y semanas que se sustituirán', () => {
            const weeks = { '2026-12-07': sampleWeek(), [WEEK]: sampleWeek() };
            const { backup } = parseBackup(backupText({ weeks }));
            assert.deepEqual(summarizeImport(backup, [WEEK, '2026-11-30']), {
                totalWeeks: 2, newWeeks: 1, replacedWeeks: 1, hasSettings: true,
            });
        });
    });

    describe('csv: formato', () => {
        it('horas en decimal con coma', () => {
            assert.equal(formatDecimalHours(H(8) + 30), '8,50');
            assert.equal(formatDecimalHours(-30), '-0,50');
            assert.equal(formatDecimalHours(null), '');
        });
        it('pone comillas a los valores con ";" o comillas', () => {
            assert.equal(escapeCell('a;b'), '"a;b"');
            assert.equal(escapeCell('di "hola"'), '"di ""hola"""');
            assert.equal(escapeCell('normal'), 'normal');
        });
    });

    describe('csv.buildWeeksCsv', () => {
        const lines = buildWeeksCsv({ [WEEK]: sampleWeek() }, DEFAULT_SETTINGS).trim().split('\r\n');

        it('una cabecera y una fila por día laborable', () => {
            assert.equal(lines.length, 6);
            assert.equal(lines[0], HEADERS.join(';'));
        });
        it('lunes cerrado con 8h 30min: +0,50 horas extra', () => {
            assert.equal(lines[1],
                '2026-12-14;14/12/2026;lunes;Laborable;08:30;14:30;15:15;17:45;;8,00;8,50;0,50');
        });
        it('jueves de vacaciones: sin fichajes ni horas', () => {
            assert.equal(lines[4], '2026-12-14;17/12/2026;jueves;Vacaciones;;;;;;0,00;;');
        });
        it('días pendientes: horas objetivo repartidas, sin trabajadas ni extra', () => {
            assert.equal(lines[2], '2026-12-14;15/12/2026;martes;Laborable;;;;;;8,75;;');
        });
        it('las pausas salen en horas decimales y se descuentan de lo trabajado', () => {
            const week = sampleWeek();
            week.days[0] = { ...week.days[0], breaks: [{ start: '10:30', end: '10:45' }] };
            const row = buildWeeksCsv({ [WEEK]: week }, DEFAULT_SETTINGS).trim().split('\r\n')[1];
            assert.equal(row, '2026-12-14;14/12/2026;lunes;Laborable;08:30;14:30;15:15;17:45;0,25;8,00;8,25;0,25');
        });
        it('las semanas salen ordenadas por fecha', () => {
            const csv = buildWeeksCsv({ '2026-12-21': sampleWeek(), [WEEK]: sampleWeek() }, DEFAULT_SETTINGS);
            const weekKeys = csv.trim().split('\r\n').slice(1).map((line) => line.split(';')[0]);
            assert.equal(weekKeys[0], WEEK);
            assert.equal(weekKeys[9], '2026-12-21');
        });
    });
})(window.App, window.TestRunner);
