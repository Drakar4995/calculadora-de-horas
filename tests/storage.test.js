/**
 * Pruebas del almacenamiento. Usan un backend en memoria para no tocar
 * los datos reales guardados en localStorage.
 */
(function (App, TestRunner) {
    'use strict';

    const { describe, it, assert } = TestRunner;
    const { createStorage, createMemoryBackend, KEYS, SCHEMA_VERSION } = App.storage;
    const { normalizeSettings, DEFAULT_SETTINGS } = App.logic.settings;
    const { createEmptyDay, createEmptyWeek, normalizeDays, normalizeWeek, isWeekEmpty, DAY_TYPES } = App.logic.week;

    const H = (hours) => hours * 60;
    const WEEK = '2026-12-14';

    /** Crea un almacenamiento nuevo y vacío, y devuelve también su backend para inspeccionarlo. */
    function freshStorage() {
        const backend = createMemoryBackend();
        return { storage: createStorage(backend), backend };
    }

    function sampleWeek() {
        const week = createEmptyWeek();
        week.days[0] = { ...createEmptyDay(), entry: '08:30', lunchStart: '14:30', lunchEnd: '15:15', exit: '17:15' };
        week.days[2] = { ...createEmptyDay(), dayType: DAY_TYPES.HOLIDAY };
        return week;
    }

    describe('settings.normalizeSettings', () => {
        it('sin datos devuelve la configuración por defecto', () => {
            assert.deepEqual(normalizeSettings(null), DEFAULT_SETTINGS);
        });
        it('mantiene los valores válidos', () => {
            const settings = normalizeSettings({
                weeklyTargetMinutes: H(37) + 30,
                dailyTargetMinutes: [H(8), H(8), H(8), H(8), H(5) + 30],
                defaultLunchMinutes: 30,
            });
            assert.equal(settings.weeklyTargetMinutes, H(37) + 30);
            assert.deepEqual(settings.dailyTargetMinutes, [H(8), H(8), H(8), H(8), H(5) + 30]);
            assert.equal(settings.defaultLunchMinutes, 30);
        });
        it('sustituye los valores no válidos por los de por defecto', () => {
            const settings = normalizeSettings({
                weeklyTargetMinutes: -5,
                dailyTargetMinutes: [H(7), 'abc', null],
                defaultLunchMinutes: 12.5,
            });
            assert.equal(settings.weeklyTargetMinutes, H(40));
            assert.deepEqual(settings.dailyTargetMinutes, [H(7), H(9), H(9), H(8), H(6)]);
            assert.equal(settings.defaultLunchMinutes, 45);
        });
    });

    describe('settings.parseSettingsForm', () => {
        const { parseSettingsForm } = App.logic.settings;
        const validForm = { weekly: '40', daily: ['8', '9:00', '9', '8,5', '5:30'], lunch: '45' };

        it('convierte un formulario válido en configuración', () => {
            const { settings, errors } = parseSettingsForm(validForm);
            assert.deepEqual(errors, {});
            assert.equal(settings.weeklyTargetMinutes, H(40));
            assert.deepEqual(settings.dailyTargetMinutes, [H(8), H(9), H(9), H(8) + 30, H(5) + 30]);
            assert.equal(settings.defaultLunchMinutes, 45);
        });
        it('acepta un objetivo semanal que no coincide con la suma de los días', () => {
            const { errors } = parseSettingsForm({ ...validForm, weekly: '37:30' });
            assert.deepEqual(errors, {});
        });
        it('marca los campos no válidos y no devuelve configuración', () => {
            const { settings, errors } = parseSettingsForm({
                weekly: 'cuarenta', daily: ['8', '', '9', '25', '6'], lunch: '4.5',
            });
            assert.equal(settings, null);
            assert.deepEqual(Object.keys(errors).sort(), ['daily1', 'daily3', 'lunch', 'weekly']);
        });
        it('rechaza valores fuera de los límites', () => {
            const { errors } = parseSettingsForm({ ...validForm, weekly: '400', lunch: '300' });
            assert.deepEqual(Object.keys(errors).sort(), ['lunch', 'weekly']);
        });
    });

    describe('settings.parseOptionalDuration / parseOptionalLunchMinutes', () => {
        const { parseOptionalDuration, parseOptionalLunchMinutes } = App.logic.settings;

        it('un campo vacío significa "automático" y no es un error', () => {
            assert.deepEqual(parseOptionalDuration('  ', H(24)), { minutes: null, error: null });
            assert.deepEqual(parseOptionalLunchMinutes(''), { minutes: null, error: null });
        });
        it('acepta horas en cualquier formato', () => {
            assert.equal(parseOptionalDuration('7,5', H(24)).minutes, H(7) + 30);
            assert.equal(parseOptionalDuration('7:30', H(24)).minutes, H(7) + 30);
        });
        it('acepta 0 como valor', () => {
            assert.deepEqual(parseOptionalDuration('0', H(24)), { minutes: 0, error: null });
            assert.deepEqual(parseOptionalLunchMinutes('0'), { minutes: 0, error: null });
        });
        it('marca error con formato incorrecto o por encima del máximo', () => {
            assert.isTrue(Boolean(parseOptionalDuration('ocho', H(24)).error));
            assert.isTrue(Boolean(parseOptionalDuration('25', H(24)).error));
            assert.isTrue(Boolean(parseOptionalLunchMinutes('15.5').error));
            assert.isTrue(Boolean(parseOptionalLunchMinutes('300').error));
        });
        it('la comida acepta minutos enteros', () => {
            assert.equal(parseOptionalLunchMinutes('15').minutes, 15);
        });
    });

    describe('week.normalizeDays', () => {
        it('siempre devuelve 5 días', () => {
            assert.equal(normalizeDays(undefined).length, 5);
            assert.equal(normalizeDays([{}, {}]).length, 5);
        });
        it('limpia tipos de día y valores no válidos', () => {
            const [day] = normalizeDays([{ dayType: 'inventado', lunchMinutes: -10, entry: 830, exit: ' 17:15 ' }]);
            assert.equal(day.dayType, DAY_TYPES.WORK);
            assert.equal(day.lunchMinutes, null);
            assert.equal(day.entry, '');
            assert.equal(day.exit, '17:15');
        });
        it('detecta una semana vacía', () => {
            assert.isTrue(isWeekEmpty(createEmptyWeek()));
            assert.isFalse(isWeekEmpty(sampleWeek()));
        });
        it('una semana con objetivo propio no está vacía', () => {
            assert.isFalse(isWeekEmpty({ ...createEmptyWeek(), targetOverrideMinutes: H(35) }));
        });
    });

    describe('week.normalizeWeek', () => {
        it('sin datos devuelve una semana vacía', () => {
            assert.deepEqual(normalizeWeek(null), createEmptyWeek());
        });
        it('mantiene un objetivo semanal propio válido', () => {
            assert.equal(normalizeWeek({ targetOverrideMinutes: H(35) }).targetOverrideMinutes, H(35));
        });
        it('descarta un objetivo semanal propio no válido', () => {
            assert.equal(normalizeWeek({ targetOverrideMinutes: '35' }).targetOverrideMinutes, null);
        });
    });

    describe('storage: tema', () => {
        it('sin tema guardado devuelve null', () => {
            assert.equal(freshStorage().storage.loadTheme(), null);
        });
        it('guarda y recupera el tema', () => {
            const { storage } = freshStorage();
            assert.isTrue(storage.saveTheme('dark'));
            assert.equal(storage.loadTheme(), 'dark');
        });
        it('rechaza temas no válidos', () => {
            const { storage } = freshStorage();
            assert.isFalse(storage.saveTheme('rosa'));
            assert.equal(storage.loadTheme(), null);
        });
    });

    describe('storage: configuración', () => {
        it('sin datos devuelve la configuración por defecto', () => {
            assert.deepEqual(freshStorage().storage.loadSettings(), DEFAULT_SETTINGS);
        });
        it('guarda y recupera la configuración', () => {
            const { storage } = freshStorage();
            const settings = { ...DEFAULT_SETTINGS, defaultLunchMinutes: 30 };
            storage.saveSettings(settings);
            assert.equal(storage.loadSettings().defaultLunchMinutes, 30);
        });
        it('guarda los datos con su versión de formato', () => {
            const { storage, backend } = freshStorage();
            storage.saveSettings(DEFAULT_SETTINGS);
            const envelope = JSON.parse(backend.getItem(KEYS.SETTINGS));
            assert.equal(envelope.version, SCHEMA_VERSION);
        });
        it('si el dato está corrupto, usa la configuración por defecto', () => {
            const { storage, backend } = freshStorage();
            backend.setItem(KEYS.SETTINGS, '{esto no es JSON');
            assert.deepEqual(storage.loadSettings(), DEFAULT_SETTINGS);
        });
    });

    describe('storage: semanas', () => {
        it('una semana sin datos se carga vacía', () => {
            const week = freshStorage().storage.loadWeek(WEEK);
            assert.equal(week.days.length, 5);
            assert.isTrue(isWeekEmpty(week));
        });
        it('guarda y recupera los fichajes y tipos de día', () => {
            const { storage } = freshStorage();
            storage.saveWeek(WEEK, sampleWeek());
            const { days } = storage.loadWeek(WEEK);
            assert.equal(days[0].entry, '08:30');
            assert.equal(days[0].exit, '17:15');
            assert.equal(days[2].dayType, DAY_TYPES.HOLIDAY);
        });
        it('guarda y recupera el objetivo semanal propio', () => {
            const { storage } = freshStorage();
            storage.saveWeek(WEEK, { ...createEmptyWeek(), targetOverrideMinutes: H(35) });
            assert.equal(storage.loadWeek(WEEK).targetOverrideMinutes, H(35));
        });
        it('cada semana se guarda por separado', () => {
            const { storage } = freshStorage();
            storage.saveWeek(WEEK, sampleWeek());
            assert.isTrue(isWeekEmpty(storage.loadWeek('2026-12-21')));
        });
        it('lista las semanas guardadas en orden', () => {
            const { storage } = freshStorage();
            storage.saveWeek('2026-12-21', sampleWeek());
            storage.saveWeek('2026-12-07', sampleWeek());
            storage.saveTheme('dark');
            assert.deepEqual(storage.listWeekKeys(), ['2026-12-07', '2026-12-21']);
        });
        it('guardar una semana vacía la borra', () => {
            const { storage } = freshStorage();
            storage.saveWeek(WEEK, sampleWeek());
            storage.saveWeek(WEEK, createEmptyWeek());
            assert.deepEqual(storage.listWeekKeys(), []);
        });
        it('borra una semana', () => {
            const { storage } = freshStorage();
            storage.saveWeek(WEEK, sampleWeek());
            storage.removeWeek(WEEK);
            assert.deepEqual(storage.listWeekKeys(), []);
        });
        it('rechaza claves de semana no válidas', () => {
            const { storage } = freshStorage();
            let failed = false;
            try {
                storage.loadWeek('14/12/2026');
            } catch (error) {
                failed = true;
            }
            assert.isTrue(failed);
        });
    });

    describe('storage: copia de seguridad', () => {
        it('carga todas las semanas guardadas por su clave', () => {
            const { storage } = freshStorage();
            storage.saveWeek('2026-12-21', sampleWeek());
            storage.saveWeek(WEEK, sampleWeek());
            const weeks = storage.loadAllWeeks();
            assert.deepEqual(Object.keys(weeks), [WEEK, '2026-12-21']);
            assert.equal(weeks[WEEK].days[0].entry, '08:30');
        });
        it('importar combina: sustituye las semanas repetidas y mantiene el resto', () => {
            const { storage } = freshStorage();
            storage.saveWeek('2026-12-07', sampleWeek());
            storage.saveWeek(WEEK, sampleWeek());

            const imported = { ...createEmptyWeek(), targetOverrideMinutes: H(35) };
            assert.isTrue(storage.importBackup({ settings: null, weeks: { [WEEK]: imported, '2026-12-21': sampleWeek() } }));

            assert.deepEqual(storage.listWeekKeys(), ['2026-12-07', WEEK, '2026-12-21']);
            assert.equal(storage.loadWeek(WEEK).targetOverrideMinutes, H(35));
            assert.equal(storage.loadWeek(WEEK).days[0].entry, '');
            assert.equal(storage.loadWeek('2026-12-07').days[0].entry, '08:30');
        });
        it('importar sustituye la configuración si la copia la trae', () => {
            const { storage } = freshStorage();
            storage.importBackup({ settings: { ...DEFAULT_SETTINGS, defaultLunchMinutes: 30 }, weeks: {} });
            assert.equal(storage.loadSettings().defaultLunchMinutes, 30);
        });
    });

    describe('storage: errores al guardar', () => {
        it('si el almacenamiento está lleno, devuelve false sin romper la app', () => {
            const fullBackend = createMemoryBackend();
            fullBackend.setItem = () => { throw new Error('QuotaExceededError'); };
            const storage = createStorage(fullBackend);
            assert.isFalse(storage.saveWeek(WEEK, sampleWeek()));
            assert.isFalse(storage.saveTheme('dark'));
        });
    });
})(window.App, window.TestRunner);
