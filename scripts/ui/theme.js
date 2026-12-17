/**
 * Gestión del tema visual (claro / oscuro).
 *
 * - Si el usuario ya eligió un tema, se respeta su elección guardada.
 * - Si no, se usa la preferencia del sistema operativo.
 *
 * Este archivo se carga en <head> sin "defer" para aplicar el tema antes de
 * que se pinte la página. Enlazar el botón se hace después, desde main.js.
 */
(function (App) {
    'use strict';

    const THEMES = Object.freeze({ LIGHT: 'light', DARK: 'dark' });

    function getSystemTheme() {
        const prefersDark = window.matchMedia &&
            window.matchMedia('(prefers-color-scheme: dark)').matches;
        return prefersDark ? THEMES.DARK : THEMES.LIGHT;
    }

    function getCurrentTheme() {
        return document.documentElement.dataset.theme || THEMES.LIGHT;
    }

    function applyTheme(theme) {
        document.documentElement.dataset.theme = theme;
    }

    /** Actualiza el texto, icono y etiqueta accesible del botón según el tema actual. */
    function updateToggleButton(button) {
        const isDark = getCurrentTheme() === THEMES.DARK;
        const nextLabel = isDark ? 'Tema claro' : 'Tema oscuro';

        button.querySelector('.theme-toggle__icon').textContent = isDark ? '☀️' : '🌙';
        button.querySelector('.theme-toggle__label').textContent = nextLabel;
        button.setAttribute('aria-label', `Cambiar a ${nextLabel.toLowerCase()}`);
    }

    function toggleTheme() {
        const nextTheme = getCurrentTheme() === THEMES.DARK ? THEMES.LIGHT : THEMES.DARK;
        applyTheme(nextTheme);
        App.storage.saveTheme(nextTheme);
    }

    /** Enlaza el botón de cambio de tema. Se llama cuando el DOM está listo. */
    function initThemeToggle(button) {
        if (!button) return;

        updateToggleButton(button);
        button.addEventListener('click', () => {
            toggleTheme();
            updateToggleButton(button);
        });
    }

    // Aplicar el tema inmediatamente, antes del primer pintado.
    applyTheme(App.storage.loadTheme() || getSystemTheme());

    App.ui.theme = {
        initThemeToggle,
    };
})(window.App);
