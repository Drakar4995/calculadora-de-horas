/**
 * Fichaje rápido: qué toca fichar ahora en un día.
 *
 * Orden: entrada → salida a comer → regreso de comer → salida.
 * La comida se puede saltar (ir directo a la salida) si ese día no es
 * obligatoria; con la salida fichada el día está terminado.
 *
 * Además se pueden hacer pausas mientras se trabaja (no durante la comida):
 * con una pausa empezada, lo siguiente es siempre terminarla.
 *
 * Es una lógica pura: no toca el DOM ni el almacenamiento.
 */
(function (App) {
    'use strict';

    const { parseTime } = App.utils.time;

    const PUNCHES = Object.freeze({
        ENTRY: 'entry',
        LUNCH_START: 'lunchStart',
        LUNCH_END: 'lunchEnd',
        EXIT: 'exit',
        BREAK_START: 'breakStart',
        BREAK_END: 'breakEnd',
    });

    /** Orden de los fichajes del día. */
    const ORDER = Object.freeze([PUNCHES.ENTRY, PUNCHES.LUNCH_START, PUNCHES.LUNCH_END, PUNCHES.EXIT]);

    const LABELS = Object.freeze({
        // action: texto del botón · done: etiqueta con la hora · noun: con artículo, para los mensajes.
        [PUNCHES.ENTRY]: { action: 'Fichar entrada', done: 'Entrada', noun: 'la entrada' },
        [PUNCHES.LUNCH_START]: { action: 'Fichar salida a comer', done: 'Salida a comer', noun: 'la salida a comer' },
        [PUNCHES.LUNCH_END]: { action: 'Fichar regreso de comer', done: 'Regreso de comer', noun: 'el regreso de comer' },
        [PUNCHES.EXIT]: { action: 'Fichar salida', done: 'Salida', noun: 'la salida' },
        [PUNCHES.BREAK_START]: { action: 'Iniciar pausa', done: 'Inicio de pausa', noun: 'el inicio de la pausa' },
        [PUNCHES.BREAK_END]: { action: 'Terminar pausa', done: 'Fin de pausa', noun: 'el fin de la pausa' },
    });

    const BREAK_PUNCHES = [PUNCHES.BREAK_START, PUNCHES.BREAK_END];

    function isPunched(day, key) {
        return parseTime(day[key]) !== null;
    }

    function getBreaks(day) {
        return Array.isArray(day.breaks) ? day.breaks : [];
    }

    /** Posición de la pausa empezada y sin terminar, o -1. */
    function getOpenBreakIndex(day) {
        return getBreaks(day).findIndex((item) => parseTime(item.start) !== null && !item.end);
    }

    /**
     * Indica si ahora se puede empezar una pausa: ya se ha entrado, no se ha
     * salido, no se está comiendo y no hay otra pausa en curso.
     */
    function canStartBreak(day) {
        const isAtLunch = isPunched(day, PUNCHES.LUNCH_START) && !isPunched(day, PUNCHES.LUNCH_END);
        return isPunched(day, PUNCHES.ENTRY) && !isPunched(day, PUNCHES.EXIT) &&
            !isAtLunch && getOpenBreakIndex(day) < 0;
    }

    /**
     * Siguiente fichaje del día.
     * @param {Object} day - Día con entry, lunchStart, lunchEnd y exit ("HH:MM" o "").
     * @returns {string|null} Clave del siguiente fichaje, o null si el día ya tiene la salida.
     */
    function getNextPunch(day) {
        if (isPunched(day, PUNCHES.EXIT)) return null;
        if (getOpenBreakIndex(day) >= 0) return PUNCHES.BREAK_END;
        return ORDER.find((key) => !isPunched(day, key)) || null;
    }

    /**
     * Indica si se puede fichar la salida saltándose la comida: solo cuando toca
     * la salida a comer y la comida no es obligatoria ese día.
     * @param {Object} day
     * @param {boolean} lunchRequired - De calculateDay(...).lunchRequired.
     */
    function canSkipLunch(day, lunchRequired) {
        return getNextPunch(day) === PUNCHES.LUNCH_START && !lunchRequired;
    }

    /** Hora actual en formato "HH:MM" (sin segundos). */
    function formatNow(now) {
        const pad = (number) => String(number).padStart(2, '0');
        return `${pad(now.getHours())}:${pad(now.getMinutes())}`;
    }

    /**
     * Devuelve el día con un fichaje nuevo. No modifica el original.
     * @param {Object} day
     * @param {string} key - Una de PUNCHES.
     * @param {string} time - "HH:MM".
     */
    function applyPunch(day, key, time) {
        if (key === PUNCHES.BREAK_START) {
            return { ...day, breaks: [...getBreaks(day), { start: time, end: '' }] };
        }
        if (key === PUNCHES.BREAK_END) {
            const openIndex = getOpenBreakIndex(day);
            if (openIndex < 0) throw new Error('No hay ninguna pausa en curso.');
            return {
                ...day,
                breaks: getBreaks(day).map((item, index) => (index === openIndex ? { ...item, end: time } : item)),
            };
        }
        if (!ORDER.includes(key)) throw new Error(`Fichaje desconocido: ${key}`);
        return { ...day, [key]: time };
    }

    /**
     * Deshace un fichaje solo si el campo sigue teniendo la hora que se fichó
     * (si el usuario la cambió a mano después, no se toca).
     * @returns {Object|null} Día sin ese fichaje, o null si no se puede deshacer.
     */
    function undoPunch(day, key, time) {
        const breaks = getBreaks(day);

        if (key === PUNCHES.BREAK_START) {
            // Solo se quita la pausa si sigue sin terminar y con la misma hora de inicio.
            const index = breaks.findIndex((item) => item.start === time && !item.end);
            if (index < 0) return null;
            return { ...day, breaks: breaks.filter((_, i) => i !== index) };
        }
        if (key === PUNCHES.BREAK_END) {
            const index = breaks.map((item) => item.end).lastIndexOf(time);
            if (index < 0) return null;
            return { ...day, breaks: breaks.map((item, i) => (i === index ? { ...item, end: '' } : item)) };
        }

        if (!ORDER.includes(key) || day[key] !== time) return null;
        return { ...day, [key]: '' };
    }

    /** Indica si el último fichaje rápido sigue igual en el día (para ofrecer Deshacer). */
    function canUndoPunch(day, key, time) {
        return undoPunch(day, key, time) !== null;
    }

    App.logic.punch = {
        PUNCHES,
        ORDER,
        LABELS,
        BREAK_PUNCHES,
        getNextPunch,
        getOpenBreakIndex,
        canStartBreak,
        canSkipLunch,
        canUndoPunch,
        formatNow,
        applyPunch,
        undoPunch,
    };
})(window.App);
