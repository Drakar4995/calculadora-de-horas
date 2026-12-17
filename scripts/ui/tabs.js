/**
 * Pestañas accesibles (role="tablist").
 *
 * - Clic en una pestaña: la activa y muestra su panel (aria-controls).
 * - Teclado: flechas izquierda/derecha, Inicio y Fin cambian de pestaña.
 * - Solo la pestaña activa está en el orden del tabulador (tabindex).
 */
(function (App) {
    'use strict';

    /**
     * @param {HTMLElement} tablist - Contenedor con role="tablist".
     * @param {(tabId: string) => void} onChange - Se llama al cambiar de pestaña.
     * @returns {{select: (tabId: string) => void}}
     */
    function initTabs(tablist, onChange) {
        const tabs = [...tablist.querySelectorAll('[role="tab"]')];
        const panelOf = (tab) => document.getElementById(tab.getAttribute('aria-controls'));

        function select(tabId, { focus } = {}) {
            const target = tabs.find((tab) => tab.id === tabId);
            if (!target || target.getAttribute('aria-selected') === 'true') {
                if (target && focus) target.focus();
                return;
            }

            tabs.forEach((tab) => {
                const isSelected = tab === target;
                tab.setAttribute('aria-selected', String(isSelected));
                tab.tabIndex = isSelected ? 0 : -1;
                panelOf(tab).hidden = !isSelected;
            });
            if (focus) target.focus();
            onChange(tabId);
        }

        tablist.addEventListener('click', (event) => {
            const tab = event.target.closest('[role="tab"]');
            if (tab) select(tab.id);
        });

        tablist.addEventListener('keydown', (event) => {
            const current = tabs.indexOf(document.activeElement);
            if (current < 0) return;

            const moves = {
                ArrowRight: (current + 1) % tabs.length,
                ArrowLeft: (current - 1 + tabs.length) % tabs.length,
                Home: 0,
                End: tabs.length - 1,
            };
            if (!(event.key in moves)) return;

            event.preventDefault();
            select(tabs[moves[event.key]].id, { focus: true });
        });

        return { select };
    }

    App.ui.tabs = {
        initTabs,
    };
})(window.App);
