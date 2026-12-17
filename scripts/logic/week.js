/**
 * Lógica de cálculo de una SEMANA de trabajo (lunes a viernes).
 *
 * Reglas:
 *   - Objetivo semanal = objetivo configurado (40h), o el propio de esa
 *     semana si se ha cambiado, − horas de ausencia (festivos y vacaciones).
 *   - Cada día tiene unas horas de referencia: las configuradas para ese día
 *     menos su ausencia, o las que el usuario fije a mano para esa semana.
 *   - Un día está "cerrado" cuando tiene la salida fichada y no tiene errores:
 *     cuenta lo realmente trabajado.
 *   - Las horas que faltan se reparten automáticamente entre los días
 *     pendientes de lunes a jueves, partiendo de sus horas de referencia y
 *     sumando o restando a partes iguales la diferencia acumulada.
 *   - El viernes y los días con horas fijadas a mano no absorben diferencias.
 *   - Horas extra del día = trabajado − referencia del día.
 *     Horas extra de la semana = trabajado − objetivo semanal.
 *
 * Es una lógica pura: no toca el DOM ni el almacenamiento.
 */
(function (App) {
    'use strict';

    const { calculateDay } = App.logic.day;
    const { DEFAULT_SETTINGS } = App.logic.settings;

    const H = (hours) => hours * 60;
    const FRIDAY_INDEX = 4;

    const DAY_TYPES = Object.freeze({
        WORK: 'work',
        HOLIDAY: 'holiday',
        VACATION: 'vacation',
        HALF_VACATION: 'half-vacation',
        CUSTOM: 'custom',
    });

    /**
     * Descripción de cada tipo de día.
     *   absenceMinutes: horas que resta al objetivo semanal (null = las indica el usuario).
     *   isDayOff: si es true, ese día no se trabaja.
     */
    const DAY_TYPE_INFO = Object.freeze({
        [DAY_TYPES.WORK]: { label: 'Laborable', absenceMinutes: 0, isDayOff: false },
        [DAY_TYPES.HOLIDAY]: { label: 'Festivo', absenceMinutes: H(8), isDayOff: true },
        [DAY_TYPES.VACATION]: { label: 'Vacaciones', absenceMinutes: H(8), isDayOff: true },
        [DAY_TYPES.HALF_VACATION]: { label: 'Medio día de vacaciones', absenceMinutes: H(4), isDayOff: false },
        [DAY_TYPES.CUSTOM]: { label: 'Ausencia personalizada', absenceMinutes: null, isDayOff: false },
    });

    /** Crea un día vacío con la estructura que se guardará en cada semana. */
    function createEmptyDay() {
        return {
            dayType: DAY_TYPES.WORK,
            absenceMinutes: null,        // Solo para el tipo "custom".
            targetOverrideMinutes: null, // Horas fijadas a mano para ese día (null = automático).
            lunchMinutes: null,          // Duración de la comida ese día (null = la de la configuración).
            entry: '',
            lunchStart: '',
            lunchEnd: '',
            exit: '',
            breaks: [],                  // Pausas además de la comida: [{ start: "HH:MM", end: "HH:MM" }].
        };
    }

    /** Máximo de pausas por día que se guardan (evita datos corruptos enormes). */
    const MAX_BREAKS_PER_DAY = 20;

    /** Pausas válidas a partir de cualquier dato: textos recortados, sin filas que no sean objetos. */
    function normalizeBreaks(rawBreaks) {
        if (!Array.isArray(rawBreaks)) return [];
        return rawBreaks
            .filter((item) => item && typeof item === 'object')
            .slice(0, MAX_BREAKS_PER_DAY)
            .map((item) => ({
                start: typeof item.start === 'string' ? item.start.trim() : '',
                end: typeof item.end === 'string' ? item.end.trim() : '',
            }));
    }

    const TIME_FIELDS = ['entry', 'lunchStart', 'lunchEnd', 'exit'];
    const NUMBER_FIELDS = ['absenceMinutes', 'targetOverrideMinutes', 'lunchMinutes'];

    /**
     * Devuelve un día completo y válido a partir de cualquier dato (p. ej. leído
     * de localStorage). Lo que falte o no sea válido toma el valor de un día vacío.
     */
    function normalizeDay(raw) {
        const day = createEmptyDay();
        if (!raw || typeof raw !== 'object') return day;

        if (DAY_TYPE_INFO[raw.dayType]) day.dayType = raw.dayType;

        NUMBER_FIELDS.forEach((field) => {
            if (Number.isInteger(raw[field]) && raw[field] >= 0) day[field] = raw[field];
        });

        TIME_FIELDS.forEach((field) => {
            if (typeof raw[field] === 'string') day[field] = raw[field].trim();
        });

        day.breaks = normalizeBreaks(raw.breaks);
        return day;
    }

    /** Devuelve siempre 5 días (lunes a viernes) válidos. */
    function normalizeDays(rawDays) {
        const source = Array.isArray(rawDays) ? rawDays : [];
        return [0, 1, 2, 3, 4].map((index) => normalizeDay(source[index]));
    }

    /**
     * Crea una semana vacía con la estructura que se guarda en localStorage.
     *   targetOverrideMinutes: objetivo semanal solo para esa semana (null = el de la configuración).
     *   days: los 5 días, de lunes a viernes.
     */
    function createEmptyWeek() {
        return {
            targetOverrideMinutes: null,
            days: normalizeDays([]),
        };
    }

    /** Devuelve una semana completa y válida a partir de cualquier dato. */
    function normalizeWeek(raw) {
        const source = raw && typeof raw === 'object' ? raw : {};
        const override = source.targetOverrideMinutes;

        return {
            targetOverrideMinutes: Number.isInteger(override) && override >= 0 ? override : null,
            days: normalizeDays(source.days),
        };
    }

    /** Indica si un día no tiene ningún dato distinto de un día vacío. */
    function isDayEmpty(day) {
        const empty = createEmptyDay();
        const hasBreaks = Array.isArray(day.breaks) && day.breaks.some((item) => item.start || item.end);
        return !hasBreaks && Object.keys(empty)
            .filter((field) => field !== 'breaks')
            .every((field) => day[field] === empty[field]);
    }

    /** Indica si una semana no tiene ningún dato (ni fichajes, ni ausencias, ni objetivo propio). */
    function isWeekEmpty(week) {
        return week.targetOverrideMinutes === null && week.days.every(isDayEmpty);
    }

    function sum(numbers) {
        return numbers.reduce((total, value) => total + value, 0);
    }

    function getDayTypeInfo(dayType) {
        return DAY_TYPE_INFO[dayType] || DAY_TYPE_INFO[DAY_TYPES.WORK];
    }

    /** Minutos de ausencia de un día según su tipo. */
    function getAbsenceMinutes(day) {
        const info = getDayTypeInfo(day.dayType);
        if (info.absenceMinutes !== null) return info.absenceMinutes;

        return Number.isFinite(day.absenceMinutes) ? Math.max(0, day.absenceMinutes) : 0;
    }

    function hasOverride(day) {
        return Number.isFinite(day.targetOverrideMinutes);
    }

    /**
     * Horas de referencia del día: las fijadas a mano o las configuradas menos la ausencia.
     * Un día libre (festivo o vacaciones) siempre tiene 0.
     */
    function getReferenceMinutes(day, configuredMinutes) {
        if (getDayTypeInfo(day.dayType).isDayOff) return 0;
        if (hasOverride(day)) return Math.max(0, day.targetOverrideMinutes);

        return Math.max(0, configuredMinutes - getAbsenceMinutes(day));
    }

    /**
     * Reparte un total de minutos entre varios días partiendo de sus horas de referencia.
     * La diferencia (positiva o negativa) se reparte a partes iguales en minutos enteros;
     * los minutos sobrantes van a los primeros días. Ningún día queda por debajo de 0.
     *
     * @param {number} totalMinutes - Minutos a repartir.
     * @param {number[]} baseMinutes - Horas de referencia de cada día.
     * @returns {number[]} Minutos asignados a cada día.
     */
    function distributeMinutes(totalMinutes, baseMinutes) {
        const targets = baseMinutes.map(() => 0);
        let active = baseMinutes.map((_, index) => index);

        while (active.length > 0) {
            const difference = totalMinutes - sum(active.map((index) => baseMinutes[index]));
            const share = Math.trunc(difference / active.length);
            let leftover = difference - share * active.length;

            const proposal = active.map((index) => {
                let adjustment = share;
                if (leftover !== 0) {
                    adjustment += Math.sign(leftover);
                    leftover -= Math.sign(leftover);
                }
                return { index, minutes: baseMinutes[index] + adjustment };
            });

            const negatives = proposal.filter((item) => item.minutes < 0);
            if (negatives.length === 0) {
                proposal.forEach((item) => { targets[item.index] = item.minutes; });
                break;
            }

            // Los días que quedarían en negativo se fijan a 0 y se reparte de nuevo entre el resto.
            const negativeIndexes = negatives.map((item) => item.index);
            active = active.filter((index) => !negativeIndexes.includes(index));
        }

        return targets;
    }

    /**
     * Primera pasada: clasifica cada día y calcula lo que ya se puede saber
     * sin el reparto (ausencias, referencia y días cerrados).
     */
    function analyzeDay(day, index, settings) {
        const info = getDayTypeInfo(day.dayType);
        const referenceMinutes = getReferenceMinutes(day, settings.dailyTargetMinutes[index]);
        const lunchMinutes = Number.isFinite(day.lunchMinutes) ? day.lunchMinutes : settings.defaultLunchMinutes;

        const analysis = {
            index,
            dayType: DAY_TYPE_INFO[day.dayType] ? day.dayType : DAY_TYPES.WORK,
            label: info.label,
            isDayOff: info.isDayOff,
            absenceMinutes: getAbsenceMinutes(day),
            referenceMinutes,
            lunchMinutes,
            isClosed: false,
            isFlexible: false,
            result: null,
        };

        if (info.isDayOff) return analysis;

        const result = calculateDay({ ...day, targetMinutes: referenceMinutes, lunchMinutes });
        analysis.result = result;
        analysis.isClosed = result.workedMinutes !== null && result.errors.length === 0;
        analysis.isFlexible = !analysis.isClosed && !hasOverride(day) && index !== FRIDAY_INDEX;

        return analysis;
    }

    /**
     * Calcula una semana completa.
     *
     * @param {Object[]} days - 5 días (lunes a viernes) con la estructura de createEmptyDay().
     * @param {Object} [settings] - Configuración (ver logic/settings.js).
     * @param {{targetOverrideMinutes?: number|null}} [options] - Objetivo semanal propio de
     *        esta semana; sustituye al de la configuración (las ausencias se siguen restando).
     * @returns {Object} Resumen semanal y detalle de cada día.
     */
    function calculateWeek(days, settings, options) {
        const config = settings || DEFAULT_SETTINGS;
        const override = options && options.targetOverrideMinutes;
        const baseTargetMinutes = Number.isFinite(override) ? override : config.weeklyTargetMinutes;

        const analyzed = days.map((day, index) => analyzeDay(day, index, config));

        const absenceMinutes = sum(analyzed.map((day) => day.absenceMinutes));
        const targetMinutes = Math.max(0, baseTargetMinutes - absenceMinutes);

        const closedDays = analyzed.filter((day) => day.isClosed);
        const flexibleDays = analyzed.filter((day) => day.isFlexible);
        const fixedPendingDays = analyzed.filter((day) => !day.isDayOff && !day.isClosed && !day.isFlexible);

        const workedMinutes = sum(closedDays.map((day) => day.result.workedMinutes));
        const reservedMinutes = sum(fixedPendingDays.map((day) => day.referenceMinutes));
        const minutesForFlexibleDays = Math.max(0, targetMinutes - workedMinutes - reservedMinutes);

        const distributed = distributeMinutes(
            minutesForFlexibleDays,
            flexibleDays.map((day) => day.referenceMinutes)
        );

        const dayResults = analyzed.map((day) => {
            if (day.isDayOff) {
                return { ...day, targetMinutes: 0, extraMinutes: null };
            }
            if (day.isClosed) {
                return {
                    ...day,
                    targetMinutes: day.referenceMinutes,
                    extraMinutes: day.result.workedMinutes - day.referenceMinutes,
                };
            }

            const flexibleIndex = flexibleDays.indexOf(day);
            const dayTarget = flexibleIndex >= 0 ? distributed[flexibleIndex] : day.referenceMinutes;
            const original = days[day.index];

            return {
                ...day,
                targetMinutes: dayTarget,
                extraMinutes: null,
                result: calculateDay({ ...original, targetMinutes: dayTarget, lunchMinutes: day.lunchMinutes }),
            };
        });

        const workingDays = dayResults.filter((day) => !day.isDayOff);
        const isComplete = workingDays.every((day) => day.isClosed);

        return {
            baseTargetMinutes,             // Objetivo antes de ausencias (configuración o propio de la semana).
            hasTargetOverride: Number.isFinite(override),
            targetMinutes,                 // Objetivo de la semana ya descontadas las ausencias.
            absenceMinutes,                // Total de horas de festivos y vacaciones.
            workedMinutes,                 // Trabajado en los días cerrados.
            remainingMinutes: Math.max(0, targetMinutes - workedMinutes),
            balanceMinutes: sum(dayResults.map((day) => day.extraMinutes || 0)), // Saldo acumulado día a día.
            extraMinutes: isComplete ? workedMinutes - targetMinutes : null,      // Solo con la semana cerrada.
            isComplete,
            days: dayResults,
        };
    }

    App.logic.week = {
        FRIDAY_INDEX,
        DAY_TYPES,
        DAY_TYPE_INFO,
        createEmptyDay,
        createEmptyWeek,
        normalizeDay,
        normalizeDays,
        normalizeBreaks,
        normalizeWeek,
        isDayEmpty,
        isWeekEmpty,
        getAbsenceMinutes,
        distributeMinutes,
        calculateWeek,
    };
})(window.App);
