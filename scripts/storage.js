/**
 * Persistencia de datos en localStorage.
 *
 * Claves que se guardan (todas con el prefijo "calculadora-horas:"):
 *   theme                → "light" | "dark"
 *   settings             → configuración del usuario
 *   week:YYYY-MM-DD      → fichajes de la semana que empieza ese lunes
 *
 * Cada dato se guarda dentro de un "sobre" { version, data } para poder
 * migrar el formato en el futuro sin perder información.
 *
 * Si localStorage no está disponible (navegador bloqueado, modo privado...),
 * se usa una memoria temporal: la app funciona, pero los datos se pierden al
 * cerrar la página. isPersistent() indica en qué caso estamos.
 *
 * Este archivo se carga en <head> (sin "defer") porque theme.js lo necesita
 * antes de pintar la página. Las funciones que validan datos usan App.logic,
 * que ya está cargado cuando se llaman.
 */
(function (App) {
    'use strict';

    const KEY_PREFIX = 'calculadora-horas:';
    const KEYS = Object.freeze({
        THEME: `${KEY_PREFIX}theme`,
        SETTINGS: `${KEY_PREFIX}settings`,
        WEEK_PREFIX: `${KEY_PREFIX}week:`,
    });
    const SCHEMA_VERSION = 1;
    const WEEK_KEY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
    const THEMES = ['light', 'dark'];

    /** Almacenamiento en memoria con la misma interfaz que localStorage. */
    function createMemoryBackend() {
        const items = new Map();
        return {
            get length() { return items.size; },
            key: (index) => Array.from(items.keys())[index] ?? null,
            getItem: (key) => (items.has(key) ? items.get(key) : null),
            setItem: (key, value) => { items.set(key, String(value)); },
            removeItem: (key) => { items.delete(key); },
        };
    }

    /** Devuelve localStorage si se puede leer y escribir en él; si no, null. */
    function getLocalStorage() {
        try {
            const storage = window.localStorage;
            const probeKey = `${KEY_PREFIX}probe`;
            storage.setItem(probeKey, '1');
            storage.removeItem(probeKey);
            return storage;
        } catch (error) {
            return null;
        }
    }

    /**
     * Crea el servicio de almacenamiento sobre un backend concreto.
     * Permite usar localStorage en la app y una memoria temporal en las pruebas.
     *
     * @param {Storage|null} backend - Objeto con getItem/setItem/removeItem/key/length.
     */
    function createStorage(backend) {
        const store = backend || createMemoryBackend();
        const persistent = Boolean(backend);

        // ---- Lectura y escritura genéricas ----

        function readEnvelope(key) {
            try {
                const raw = store.getItem(key);
                if (raw === null) return null;

                const envelope = JSON.parse(raw);
                const isValid = envelope && envelope.version === SCHEMA_VERSION && 'data' in envelope;
                return isValid ? envelope.data : null;
            } catch (error) {
                return null; // Dato corrupto: se ignora y se usan los valores por defecto.
            }
        }

        /** @returns {boolean} false si no se pudo guardar (p. ej. almacenamiento lleno). */
        function writeEnvelope(key, data) {
            try {
                store.setItem(key, JSON.stringify({ version: SCHEMA_VERSION, data }));
                return true;
            } catch (error) {
                return false;
            }
        }

        function remove(key) {
            try {
                store.removeItem(key);
                return true;
            } catch (error) {
                return false;
            }
        }

        function assertWeekKey(weekKey) {
            if (!WEEK_KEY_PATTERN.test(weekKey)) {
                throw new Error(`Clave de semana no válida: "${weekKey}". Se esperaba "YYYY-MM-DD".`);
            }
        }

        // ---- Tema ----

        function loadTheme() {
            try {
                const theme = store.getItem(KEYS.THEME);
                return THEMES.includes(theme) ? theme : null;
            } catch (error) {
                return null;
            }
        }

        function saveTheme(theme) {
            if (!THEMES.includes(theme)) return false;
            try {
                store.setItem(KEYS.THEME, theme);
                return true;
            } catch (error) {
                return false;
            }
        }

        // ---- Configuración ----

        /** Devuelve la configuración guardada (completada con los valores por defecto). */
        function loadSettings() {
            return App.logic.settings.normalizeSettings(readEnvelope(KEYS.SETTINGS));
        }

        function saveSettings(settings) {
            return writeEnvelope(KEYS.SETTINGS, App.logic.settings.normalizeSettings(settings));
        }

        // ---- Semanas ----

        /**
         * Devuelve la semana indicada: { targetOverrideMinutes, days }.
         * Si no hay nada guardado, devuelve una semana vacía.
         * @param {string} weekKey - Lunes de la semana en formato "YYYY-MM-DD".
         */
        function loadWeek(weekKey) {
            assertWeekKey(weekKey);
            return App.logic.week.normalizeWeek(readEnvelope(KEYS.WEEK_PREFIX + weekKey));
        }

        /**
         * Guarda una semana. Una semana sin ningún dato se borra para no ocupar espacio.
         * @param {string} weekKey
         * @param {{targetOverrideMinutes: number|null, days: Object[]}} week
         */
        function saveWeek(weekKey, week) {
            assertWeekKey(weekKey);
            const normalized = App.logic.week.normalizeWeek(week);

            if (App.logic.week.isWeekEmpty(normalized)) {
                return remove(KEYS.WEEK_PREFIX + weekKey);
            }
            return writeEnvelope(KEYS.WEEK_PREFIX + weekKey, normalized);
        }

        function removeWeek(weekKey) {
            assertWeekKey(weekKey);
            return remove(KEYS.WEEK_PREFIX + weekKey);
        }

        /** Claves de todas las semanas guardadas, ordenadas de más antigua a más reciente. */
        function listWeekKeys() {
            const weekKeys = [];
            try {
                for (let i = 0; i < store.length; i++) {
                    const key = store.key(i);
                    if (key && key.startsWith(KEYS.WEEK_PREFIX)) {
                        const weekKey = key.slice(KEYS.WEEK_PREFIX.length);
                        if (WEEK_KEY_PATTERN.test(weekKey)) weekKeys.push(weekKey);
                    }
                }
            } catch (error) {
                return [];
            }
            return weekKeys.sort();
        }

        /** Todas las semanas guardadas: { "YYYY-MM-DD": semana }, de más antigua a más reciente. */
        function loadAllWeeks() {
            const weeks = {};
            listWeekKeys().forEach((weekKey) => { weeks[weekKey] = loadWeek(weekKey); });
            return weeks;
        }

        // ---- Copia de seguridad ----

        /**
         * Importa una copia ya validada (ver logic/backup.js) COMBINANDO los datos:
         * las semanas de la copia sustituyen a las que tengan la misma fecha y el
         * resto se mantienen. La configuración de la copia, si la trae, sustituye a la actual.
         *
         * @param {{settings: Object|null, weeks: Object<string, Object>}} backup
         * @returns {boolean} false si algún dato no se pudo guardar.
         */
        function importBackup(backup) {
            let ok = true;
            if (backup.settings) ok = saveSettings(backup.settings) && ok;
            Object.entries(backup.weeks).forEach(([weekKey, week]) => {
                ok = saveWeek(weekKey, week) && ok;
            });
            return ok;
        }

        return {
            isPersistent: () => persistent,
            loadTheme,
            saveTheme,
            loadSettings,
            saveSettings,
            loadWeek,
            saveWeek,
            removeWeek,
            listWeekKeys,
            loadAllWeeks,
            importBackup,
        };
    }

    App.storage = {
        ...createStorage(getLocalStorage()),
        KEYS,
        SCHEMA_VERSION,
        createStorage,
        createMemoryBackend,
    };
})(window.App);
