/**
 * Lógica de cálculo de UN día de trabajo.
 *
 * Reglas:
 *   - No se pueden trabajar más de 6h seguidas. Si el objetivo del día supera
 *     las 6h, la pausa para comer es obligatoria.
 *   - Si no se ha fichado la salida a comer, se propone la hora límite
 *     (entrada + 6h), que es la recomendada.
 *   - La comida dura por defecto 45 min, pero se puede cambiar en cada día.
 *   - La comida NO cuenta como tiempo trabajado.
 *   - Se pueden añadir pausas (inicio y fin) además de la comida. Tampoco
 *     cuentan como tiempo trabajado y cortan el tramo de 6h seguidas, pero no
 *     sustituyen a la comida cuando es obligatoria.
 *   - Una pausa sin terminar no se descuenta hasta que se ficha su fin.
 *   - Los fichajes que falten se rellenan con los valores previstos, de modo
 *     que siempre se puede calcular la hora de salida prevista.
 *
 * Todas las horas se manejan en minutos desde medianoche y todas las
 * duraciones en minutos (ver utils/time.js). Es una lógica pura: no toca el DOM.
 */
(function (App) {
    'use strict';

    const { parseTime } = App.utils.time;

    const MAX_CONTINUOUS_MINUTES = 6 * 60;
    const DEFAULT_LUNCH_MINUTES = 45;

    /** Errores: impiden calcular el día. */
    const ERRORS = Object.freeze({
        INVALID_TIME: 'INVALID_TIME',
        LUNCH_START_NOT_AFTER_ENTRY: 'LUNCH_START_NOT_AFTER_ENTRY',
        LUNCH_END_WITHOUT_START: 'LUNCH_END_WITHOUT_START',
        LUNCH_END_NOT_AFTER_START: 'LUNCH_END_NOT_AFTER_START',
        EXIT_NOT_AFTER_ENTRY: 'EXIT_NOT_AFTER_ENTRY',
        EXIT_NOT_AFTER_LUNCH: 'EXIT_NOT_AFTER_LUNCH',
        BREAK_END_WITHOUT_START: 'BREAK_END_WITHOUT_START',
        BREAK_START_NOT_AFTER_ENTRY: 'BREAK_START_NOT_AFTER_ENTRY',
        BREAK_END_NOT_AFTER_START: 'BREAK_END_NOT_AFTER_START',
        BREAK_NOT_FINISHED: 'BREAK_NOT_FINISHED',
        BREAK_AFTER_EXIT: 'BREAK_AFTER_EXIT',
        BREAK_OVERLAPS_LUNCH: 'BREAK_OVERLAPS_LUNCH',
        BREAKS_OVERLAP: 'BREAKS_OVERLAP',
    });

    /** Avisos: el día se calcula, pero conviene revisarlo. */
    const WARNINGS = Object.freeze({
        CONTINUOUS_WORK_EXCEEDED: 'CONTINUOUS_WORK_EXCEEDED',
        LUNCH_NOT_REGISTERED: 'LUNCH_NOT_REGISTERED',
        BREAK_IN_PROGRESS: 'BREAK_IN_PROGRESS',
        BREAK_IS_NOT_LUNCH: 'BREAK_IS_NOT_LUNCH',
    });

    const MESSAGES = Object.freeze({
        [ERRORS.INVALID_TIME]: 'Alguna de las horas no tiene un formato válido (HH:MM).',
        [ERRORS.LUNCH_START_NOT_AFTER_ENTRY]: 'La salida a comer debe ser posterior a la entrada.',
        [ERRORS.LUNCH_END_WITHOUT_START]: 'Has indicado el regreso de la comida sin la salida a comer.',
        [ERRORS.LUNCH_END_NOT_AFTER_START]: 'El regreso de la comida debe ser posterior a la salida a comer.',
        [ERRORS.EXIT_NOT_AFTER_ENTRY]: 'La salida debe ser posterior a la entrada.',
        [ERRORS.EXIT_NOT_AFTER_LUNCH]: 'La salida debe ser posterior al regreso de la comida.',
        [WARNINGS.CONTINUOUS_WORK_EXCEEDED]: 'Hay un tramo de más de 6h seguidas sin pausa.',
        [WARNINGS.LUNCH_NOT_REGISTERED]: 'Falta fichar la comida: se ha descontado la comida prevista.',
        [ERRORS.BREAK_END_WITHOUT_START]: 'Una pausa tiene hora de fin pero no de inicio.',
        [ERRORS.BREAK_START_NOT_AFTER_ENTRY]: 'Las pausas deben empezar después de la entrada.',
        [ERRORS.BREAK_END_NOT_AFTER_START]: 'El fin de una pausa debe ser posterior a su inicio.',
        [ERRORS.BREAK_NOT_FINISHED]: 'Hay una pausa sin terminar: indica su hora de fin.',
        [ERRORS.BREAK_AFTER_EXIT]: 'Las pausas deben terminar antes de la salida.',
        [ERRORS.BREAK_OVERLAPS_LUNCH]: 'Una pausa se solapa con la comida.',
        [ERRORS.BREAKS_OVERLAP]: 'Dos pausas se solapan.',
        [WARNINGS.BREAK_IN_PROGRESS]: 'Pausa en curso: la salida prevista se recalculará al terminarla.',
        [WARNINGS.BREAK_IS_NOT_LUNCH]: 'Has hecho una pausa, pero no cuenta como la comida: hoy la comida sigue siendo obligatoria.',
    });

    /**
     * Indica si la pausa para comer es obligatoria según las horas del día.
     * @param {number} targetMinutes - Minutos a trabajar ese día.
     */
    function isLunchRequired(targetMinutes) {
        return targetMinutes > MAX_CONTINUOUS_MINUTES;
    }

    /**
     * Convierte los fichajes de texto a minutos.
     * Un campo vacío se convierte en null; uno con formato incorrecto marca hasInvalid.
     */
    function parseClockIns(input) {
        const fields = ['entry', 'lunchStart', 'lunchEnd', 'exit'];
        const times = { hasInvalid: false };

        fields.forEach((field) => {
            const raw = input[field];
            const isEmpty = raw === undefined || raw === null || String(raw).trim() === '';

            if (isEmpty) {
                times[field] = null;
                return;
            }

            times[field] = parseTime(raw);
            if (times[field] === null) times.hasInvalid = true;
        });

        return times;
    }

    function isBlank(value) {
        return value === undefined || value === null || String(value).trim() === '';
    }

    /**
     * Convierte las pausas de texto a minutos. Se ignoran las filas vacías.
     * @returns {{list: Array<{start: number|null, end: number|null}>, hasInvalid: boolean}}
     */
    function parseBreaks(rawBreaks) {
        const list = [];
        let hasInvalid = false;

        (Array.isArray(rawBreaks) ? rawBreaks : []).forEach((raw) => {
            const item = raw || {};
            if (isBlank(item.start) && isBlank(item.end)) return;

            const start = isBlank(item.start) ? null : parseTime(item.start);
            const end = isBlank(item.end) ? null : parseTime(item.end);
            if ((!isBlank(item.start) && start === null) || (!isBlank(item.end) && end === null)) hasInvalid = true;
            list.push({ start, end });
        });

        list.sort((a, b) => (a.start === null ? -1 : b.start === null ? 1 : a.start - b.start));
        return { list, hasInvalid };
    }

    /** Comprueba las pausas: orden, dentro de la jornada y sin solaparse. */
    function validateBreaks(times, breaks) {
        const { entry, lunchStart, lunchEnd, exit } = times;
        const errors = new Set();
        // La comida fichada ocupa desde su salida hasta su regreso (o hasta ahora si aún no se ha vuelto).
        const lunchUntil = lunchEnd !== null ? lunchEnd : Infinity;

        breaks.forEach(({ start, end }, index) => {
            if (start === null) {
                errors.add(ERRORS.BREAK_END_WITHOUT_START);
                return;
            }
            if (start <= entry) errors.add(ERRORS.BREAK_START_NOT_AFTER_ENTRY);
            if (end !== null && end <= start) errors.add(ERRORS.BREAK_END_NOT_AFTER_START);
            if (end === null && exit !== null) errors.add(ERRORS.BREAK_NOT_FINISHED);
            if (exit !== null && (start >= exit || (end !== null && end > exit))) errors.add(ERRORS.BREAK_AFTER_EXIT);

            const breakUntil = end !== null ? end : Infinity;
            if (lunchStart !== null && start < lunchUntil && lunchStart < breakUntil) {
                errors.add(ERRORS.BREAK_OVERLAPS_LUNCH);
            }

            const next = breaks[index + 1];
            if (next && next.start !== null && next.start < breakUntil) errors.add(ERRORS.BREAKS_OVERLAP);
        });

        return [...errors];
    }

    /** Comprueba que los fichajes están en orden cronológico. Devuelve los códigos de error. */
    function validateOrder(times) {
        const { entry, lunchStart, lunchEnd, exit } = times;
        const errors = [];

        if (lunchStart !== null && lunchStart <= entry) {
            errors.push(ERRORS.LUNCH_START_NOT_AFTER_ENTRY);
        }
        if (lunchEnd !== null && lunchStart === null) {
            errors.push(ERRORS.LUNCH_END_WITHOUT_START);
        }
        if (lunchEnd !== null && lunchStart !== null && lunchEnd <= lunchStart) {
            errors.push(ERRORS.LUNCH_END_NOT_AFTER_START);
        }
        if (exit !== null && exit <= entry) {
            errors.push(ERRORS.EXIT_NOT_AFTER_ENTRY);
        }

        // Si se ha fichado la salida a comer, la salida final debe ir después de la comida.
        const lastLunchMark = lunchEnd !== null ? lunchEnd : lunchStart;
        if (exit !== null && lastLunchMark !== null && exit > entry && exit <= lastLunchMark) {
            errors.push(ERRORS.EXIT_NOT_AFTER_LUNCH);
        }

        return errors;
    }

    /**
     * Determina el tramo de comida a usar: el fichado o, si falta, el previsto.
     * @returns {{start: number, end: number, duration: number,
     *            isStartPlanned: boolean, isEndPlanned: boolean} | null}
     *          null si no hay comida (no es obligatoria y no se ha fichado).
     */
    function resolveLunch(times, targetMinutes, lunchMinutes, closedBreaks) {
        const hasRegisteredStart = times.lunchStart !== null;

        if (!hasRegisteredStart && !isLunchRequired(targetMinutes)) return null;

        let start = hasRegisteredStart ? times.lunchStart : times.entry + MAX_CONTINUOUS_MINUTES;
        if (!hasRegisteredStart) {
            // Si la hora prevista cae dentro de una pausa, la comida se prevé al terminarla.
            closedBreaks.forEach((item) => {
                if (start >= item.start && start < item.end) start = item.end;
            });
        }
        const hasRegisteredEnd = times.lunchEnd !== null;
        const end = hasRegisteredEnd ? times.lunchEnd : start + lunchMinutes;

        return {
            start,
            end,
            duration: end - start,
            isStartPlanned: !hasRegisteredStart,
            isEndPlanned: !hasRegisteredEnd,
        };
    }

    /**
     * Tramos sin trabajar (comida y pausas terminadas), ordenados y unidos
     * si se tocan o se solapan.
     * @returns {Array<{start: number, end: number}>}
     */
    function buildGaps(lunch, closedBreaks) {
        const gaps = [...closedBreaks];
        if (lunch) gaps.push({ start: lunch.start, end: lunch.end });
        gaps.sort((a, b) => a.start - b.start);

        return gaps.reduce((merged, gap) => {
            const last = merged[merged.length - 1];
            if (last && gap.start <= last.end) last.end = Math.max(last.end, gap.end);
            else merged.push({ start: gap.start, end: gap.end });
            return merged;
        }, []);
    }

    /**
     * Hora a la que se completa el objetivo del día, saltando la comida y las pausas.
     * Si el objetivo se alcanza antes de una pausa, esa pausa ya no influye.
     */
    function calculateExpectedExit(entry, targetMinutes, gaps) {
        let cursor = entry;
        let remaining = targetMinutes;

        for (const gap of gaps) {
            if (gap.start - cursor >= remaining) break;
            remaining -= Math.max(0, gap.start - cursor);
            cursor = Math.max(cursor, gap.end);
        }
        return cursor + remaining;
    }

    /** Minutos de un tramo que caen dentro de la jornada [entry, exit]. */
    function overlapWithDay(entry, exit, gap) {
        if (!gap) return 0;
        return Math.max(0, Math.min(exit, gap.end) - Math.max(entry, gap.start));
    }

    /**
     * Tramo de trabajo seguido más largo entre la entrada y la salida (real o prevista).
     * Una pausa en curso también corta el tramo en su hora de inicio.
     */
    function longestContinuousStretch(entry, exit, gaps, openBreakStart) {
        const cuts = gaps.map((gap) => ({ ...gap }));
        if (openBreakStart !== null) cuts.push({ start: openBreakStart, end: openBreakStart });
        cuts.sort((a, b) => a.start - b.start);

        let longest = 0;
        let cursor = entry;
        cuts.forEach((gap) => {
            if (gap.start >= exit) return;
            longest = Math.max(longest, gap.start - cursor);
            cursor = Math.max(cursor, gap.end);
        });
        return Math.max(longest, exit - cursor);
    }

    function createEmptyResult(targetMinutes) {
        return {
            targetMinutes,
            lunchRequired: isLunchRequired(targetMinutes),
            latestLunchStart: null, // Hora límite para salir a comer (entrada + 6h).
            lunch: null,            // Tramo de comida (fichado o previsto).
            breaks: [],             // Pausas terminadas: { start, end, duration }.
            breakMinutes: 0,        // Total de las pausas terminadas.
            hasOpenBreak: false,    // Hay una pausa empezada sin terminar.
            expectedExit: null,     // Hora de salida prevista para cumplir el objetivo.
            actualExit: null,       // Hora de salida fichada.
            workedMinutes: null,    // Tiempo trabajado real (solo con salida fichada).
            extraMinutes: null,     // Horas extra (+) o déficit (-) respecto al objetivo.
            errors: [],
            warnings: [],
        };
    }

    /**
     * Calcula un día de trabajo.
     *
     * @param {Object} input
     * @param {number} input.targetMinutes - Minutos a trabajar ese día (p. ej. 480 = 8h).
     * @param {string} [input.entry]       - Hora de entrada "HH:MM".
     * @param {string} [input.lunchStart]  - Salida a comer "HH:MM".
     * @param {string} [input.lunchEnd]    - Regreso de comer "HH:MM".
     * @param {string} [input.exit]        - Salida real "HH:MM".
     * @param {number} [input.lunchMinutes=45] - Duración prevista de la comida.
     * @param {Array<{start: string, end: string}>} [input.breaks] - Pausas "HH:MM" (fin vacío = en curso).
     * @returns {Object} Resultado (ver createEmptyResult). Horas en minutos desde medianoche.
     */
    function calculateDay(input) {
        const targetMinutes = Math.max(0, input.targetMinutes || 0);
        const lunchMinutes = Number.isFinite(input.lunchMinutes)
            ? Math.max(0, input.lunchMinutes)
            : DEFAULT_LUNCH_MINUTES;

        const result = createEmptyResult(targetMinutes);
        const times = parseClockIns(input);
        const breaks = parseBreaks(input.breaks);

        if (times.hasInvalid || breaks.hasInvalid) {
            result.errors.push(ERRORS.INVALID_TIME);
            return result;
        }

        // Sin hora de entrada todavía no hay nada que calcular.
        if (times.entry === null) return result;

        result.errors = [...validateOrder(times), ...validateBreaks(times, breaks.list)];
        if (result.errors.length > 0) return result;

        const closedBreaks = breaks.list
            .filter((item) => item.end !== null)
            .map(({ start, end }) => ({ start, end, duration: end - start }));
        const openBreak = breaks.list.find((item) => item.end === null) || null;

        const lunch = resolveLunch(times, targetMinutes, lunchMinutes, closedBreaks);
        const gaps = buildGaps(lunch, closedBreaks);

        result.latestLunchStart = result.lunchRequired ? times.entry + MAX_CONTINUOUS_MINUTES : null;
        result.lunch = lunch;
        result.breaks = closedBreaks;
        result.breakMinutes = closedBreaks.reduce((total, item) => total + item.duration, 0);
        result.hasOpenBreak = openBreak !== null;
        result.expectedExit = calculateExpectedExit(times.entry, targetMinutes, gaps);

        if (times.exit !== null) {
            const notWorked = gaps.reduce((total, gap) => total + overlapWithDay(times.entry, times.exit, gap), 0);
            const lunchOverlap = overlapWithDay(times.entry, times.exit, lunch);

            result.actualExit = times.exit;
            result.workedMinutes = times.exit - times.entry - notWorked;
            result.extraMinutes = result.workedMinutes - targetMinutes;

            const lunchIsPartlyPlanned = lunch && (lunch.isStartPlanned || lunch.isEndPlanned);
            if (lunchIsPartlyPlanned && lunchOverlap > 0) {
                result.warnings.push(WARNINGS.LUNCH_NOT_REGISTERED);
            }
        }

        const endOfDay = result.actualExit !== null ? result.actualExit : result.expectedExit;
        const openBreakStart = openBreak ? openBreak.start : null;
        if (longestContinuousStretch(times.entry, endOfDay, gaps, openBreakStart) > MAX_CONTINUOUS_MINUTES) {
            result.warnings.push(WARNINGS.CONTINUOUS_WORK_EXCEEDED);
        }

        if (openBreak) result.warnings.push(WARNINGS.BREAK_IN_PROGRESS);

        // Pausa hecha sin haber comido todavía en un día con comida obligatoria.
        const hasAnyBreak = breaks.list.length > 0;
        if (hasAnyBreak && result.lunchRequired && times.lunchStart === null && times.exit === null) {
            result.warnings.push(WARNINGS.BREAK_IS_NOT_LUNCH);
        }

        return result;
    }

    App.logic.day = {
        MAX_CONTINUOUS_MINUTES,
        DEFAULT_LUNCH_MINUTES,
        ERRORS,
        WARNINGS,
        MESSAGES,
        isLunchRequired,
        calculateDay,
    };
})(window.App);
