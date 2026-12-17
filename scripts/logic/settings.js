/**
 * Configuración de la aplicación: valores por defecto y validación.
 *
 * El usuario podrá modificarla desde el panel de configuración (paso 6).
 * Todas las duraciones están en minutos.
 */
(function (App) {
    'use strict';

    const H = (hours) => hours * 60;
    const WORKING_DAYS = 5;

    const DEFAULT_SETTINGS = Object.freeze({
        /** Horas a trabajar en una semana completa sin festivos ni vacaciones. */
        weeklyTargetMinutes: H(40),

        /** Horas habituales de cada día: lunes, martes, miércoles, jueves y viernes. */
        dailyTargetMinutes: Object.freeze([H(8), H(9), H(9), H(8), H(6)]),

        /** Duración de la comida si no se indica otra en el día. */
        defaultLunchMinutes: 45,
    });

    /** Devuelve el valor si es un número de minutos válido (entero ≥ 0); si no, el de reserva. */
    function validMinutes(value, fallback) {
        return Number.isInteger(value) && value >= 0 ? value : fallback;
    }

    /**
     * Devuelve una configuración completa y válida a partir de cualquier dato
     * (por ejemplo, lo leído de localStorage). Lo que falte o no sea válido
     * se sustituye por el valor por defecto.
     * @param {*} raw
     * @returns {{weeklyTargetMinutes: number, dailyTargetMinutes: number[], defaultLunchMinutes: number}}
     */
    function normalizeSettings(raw) {
        const source = raw && typeof raw === 'object' ? raw : {};
        const rawDaily = Array.isArray(source.dailyTargetMinutes) ? source.dailyTargetMinutes : [];

        const dailyTargetMinutes = [];
        for (let i = 0; i < WORKING_DAYS; i++) {
            dailyTargetMinutes.push(validMinutes(rawDaily[i], DEFAULT_SETTINGS.dailyTargetMinutes[i]));
        }

        return {
            weeklyTargetMinutes: validMinutes(source.weeklyTargetMinutes, DEFAULT_SETTINGS.weeklyTargetMinutes),
            dailyTargetMinutes,
            defaultLunchMinutes: validMinutes(source.defaultLunchMinutes, DEFAULT_SETTINGS.defaultLunchMinutes),
        };
    }

    /** Límites razonables para evitar errores de escritura (p. ej. "400" en vez de "40"). */
    const LIMITS = Object.freeze({
        weeklyMaxMinutes: H(7 * 24),
        dailyMaxMinutes: H(24),
        lunchMaxMinutes: H(4),
    });

    const LUNCH_PATTERN = /^\d+$/;

    /**
     * Interpreta y valida los valores escritos en el formulario de configuración.
     *
     * @param {Object} form
     * @param {string} form.weekly - Objetivo semanal ("40", "37:30", "37,5").
     * @param {string[]} form.daily - Horas de lunes a viernes, mismo formato.
     * @param {string} form.lunch - Minutos de comida ("45").
     * @returns {{settings: Object|null, errors: Object}} settings es null si hay errores.
     *          errors usa las claves "weekly", "daily0"…"daily4" y "lunch".
     */
    function parseSettingsForm(form) {
        const { parseDuration } = App.utils.time;
        const errors = {};

        const weeklyTargetMinutes = parseDuration(form.weekly);
        if (weeklyTargetMinutes === null) {
            errors.weekly = 'Escribe las horas como 40, 37:30 o 37,5.';
        } else if (weeklyTargetMinutes > LIMITS.weeklyMaxMinutes) {
            errors.weekly = 'El objetivo semanal no puede superar 168h.';
        }

        const dailyTargetMinutes = form.daily.map((value, index) => {
            const minutes = parseDuration(value);
            if (minutes === null) {
                errors[`daily${index}`] = 'Escribe las horas como 8, 8:30 u 8,5.';
            } else if (minutes > LIMITS.dailyMaxMinutes) {
                errors[`daily${index}`] = 'Un día no puede superar 24h.';
            }
            return minutes;
        });

        const lunchText = String(form.lunch).trim();
        const defaultLunchMinutes = LUNCH_PATTERN.test(lunchText) ? Number(lunchText) : null;
        if (defaultLunchMinutes === null) {
            errors.lunch = 'Escribe los minutos con un número entero, por ejemplo 45.';
        } else if (defaultLunchMinutes > LIMITS.lunchMaxMinutes) {
            errors.lunch = 'La comida no puede superar 240 minutos.';
        }

        const isValid = Object.keys(errors).length === 0;
        return {
            settings: isValid ? { weeklyTargetMinutes, dailyTargetMinutes, defaultLunchMinutes } : null,
            errors,
        };
    }

    /**
     * Valida un campo opcional de duración (horas) de la vista semanal.
     * Vacío significa "automático" y devuelve minutes = null sin error.
     *
     * @param {string} value - Texto escrito ("8", "8:30", "8,5" o vacío).
     * @param {number} maxMinutes - Máximo permitido.
     * @returns {{minutes: number|null, error: string|null}}
     */
    function parseOptionalDuration(value, maxMinutes) {
        const { parseDuration, formatDuration } = App.utils.time;
        const text = String(value ?? '').trim();
        if (text === '') return { minutes: null, error: null };

        const minutes = parseDuration(text);
        if (minutes === null) {
            return { minutes: null, error: 'Escribe las horas como 8, 8:30 u 8,5.' };
        }
        if (minutes > maxMinutes) {
            return { minutes: null, error: `No puede superar ${formatDuration(maxMinutes)}.` };
        }
        return { minutes, error: null };
    }

    /**
     * Valida el campo opcional de minutos de comida de un día.
     * Vacío significa "la de la configuración" y devuelve minutes = null sin error.
     *
     * @param {string} value
     * @returns {{minutes: number|null, error: string|null}}
     */
    function parseOptionalLunchMinutes(value) {
        const text = String(value ?? '').trim();
        if (text === '') return { minutes: null, error: null };

        if (!LUNCH_PATTERN.test(text)) {
            return { minutes: null, error: 'Escribe los minutos con un número entero, por ejemplo 45.' };
        }
        const minutes = Number(text);
        if (minutes > LIMITS.lunchMaxMinutes) {
            return { minutes: null, error: 'La comida no puede superar 240 minutos.' };
        }
        return { minutes, error: null };
    }

    App.logic.settings = {
        DEFAULT_SETTINGS,
        LIMITS,
        normalizeSettings,
        parseSettingsForm,
        parseOptionalDuration,
        parseOptionalLunchMinutes,
    };
})(window.App);
