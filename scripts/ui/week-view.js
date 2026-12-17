/**
 * Vista semanal: navegación entre semanas, resumen y una tarjeta por día.
 *
 * Funciona en dos tiempos:
 *   - showWeek(): construye la semana entera (al arrancar o al cambiar de semana).
 *   - update():   solo refresca los resultados tras un cambio, sin tocar los
 *                 campos que el usuario está editando.
 *
 * No calcula ni guarda nada: recibe los cálculos ya hechos y avisa de los
 * cambios a través de las funciones que le pasa main.js.
 */
(function (App) {
    'use strict';

    const { createElement } = App.ui.dom;
    const { addDays, getMonday, isSameDay, formatWeekRange } = App.utils.date;
    const { createDayCard } = App.ui.dayCard;
    const { createWeekSummary } = App.ui.weekSummary;

    /** Desplazamientos que acepta onNavigate. */
    const NAVIGATION = Object.freeze({ PREVIOUS: -1, CURRENT: 0, NEXT: 1 });

    function createNavigation(onNavigate) {
        const title = createElement('h2', { className: 'week-nav__title', attrs: { id: 'week-title' } });
        const subtitle = createElement('p', { className: 'week-nav__subtitle text-muted' });

        const navButton = (text, label, offset, extraClass) => {
            const button = createElement('button', {
                className: `button button--ghost ${extraClass || ''}`.trim(),
                text,
                attrs: { type: 'button', 'aria-label': label },
            });
            button.addEventListener('click', () => onNavigate(offset));
            return button;
        };

        const currentButton = navButton('Semana actual', 'Ir a la semana actual', NAVIGATION.CURRENT);

        const element = createElement('nav', { className: 'week-nav', attrs: { 'aria-label': 'Cambiar de semana' } }, [
            navButton('◀', 'Semana anterior', NAVIGATION.PREVIOUS, 'week-nav__arrow'),
            createElement('div', { className: 'week-nav__center' }, [title, subtitle, currentButton]),
            navButton('▶', 'Semana siguiente', NAVIGATION.NEXT, 'week-nav__arrow'),
        ]);

        function update(monday, today) {
            const isCurrentWeek = isSameDay(monday, getMonday(today));
            title.textContent = formatWeekRange(monday);
            subtitle.textContent = isCurrentWeek ? 'Semana actual' : '';
            subtitle.hidden = !isCurrentWeek;
            currentButton.hidden = isCurrentWeek;
        }

        return { element, update };
    }

    /**
     * Prepara la vista semanal dentro de un contenedor.
     *
     * @param {Object} options
     * @param {HTMLElement} options.container
     * @param {(offset: number) => void} options.onNavigate - -1 anterior, 0 actual, 1 siguiente.
     * @param {(index: number, changes: Object) => void} options.onDayChange
     * @param {(minutes: number|null) => void} options.onWeekTargetChange
     */
    function init({ container, onNavigate, onDayChange, onWeekTargetChange }) {
        const navigation = createNavigation(onNavigate);
        const summary = createWeekSummary({ onTargetChange: onWeekTargetChange });
        const daysGrid = createElement('div', { className: 'week-days' });
        let dayCards = [];

        container.replaceChildren(navigation.element, summary.element, daysGrid);

        /**
         * Refresca los resultados de la semana.
         * @param {{week: Object, calculation: Object, settings: Object}} data
         */
        function update({ week, calculation, settings }) {
            summary.update(calculation, settings);
            dayCards.forEach((card, index) => card.update(calculation.days[index], settings, week.days[index]));
        }

        /**
         * Construye la semana indicada.
         * @param {{monday: Date, today: Date, week: Object, calculation: Object, settings: Object}} data
         */
        function showWeek(data) {
            const { monday, today, week } = data;

            navigation.update(monday, today);
            summary.setTargetValue(week.targetOverrideMinutes);

            dayCards = week.days.map((day, index) => {
                const date = addDays(monday, index);
                return createDayCard({ index, date, isToday: isSameDay(date, today), day, onChange: onDayChange });
            });
            daysGrid.replaceChildren(...dayCards.map((card) => card.element));

            update(data);
        }

        return { showWeek, update };
    }

    App.ui.weekView = {
        NAVIGATION,
        init,
    };
})(window.App);
