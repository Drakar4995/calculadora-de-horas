/**
 * Mensajes de estado de la aplicación ("Configuración guardada", errores...).
 * Se muestran en un elemento con role="status" para que también los anuncien
 * los lectores de pantalla.
 */
(function (App) {
    'use strict';

    const HIDE_AFTER_MS = 4000;
    const KINDS = Object.freeze({ SUCCESS: 'success', ERROR: 'error', WARNING: 'warning' });

    let element = null;
    let hideTimer = null;

    function init(statusElement) {
        element = statusElement;
    }

    /**
     * Muestra un mensaje.
     * @param {string} message
     * @param {'success'|'error'|'warning'} [kind='success']
     * @param {{persistent?: boolean}} [options] - persistent: no se oculta solo.
     */
    function show(message, kind, options) {
        if (!element) return;

        clearTimeout(hideTimer);
        element.textContent = message;
        element.dataset.kind = kind || KINDS.SUCCESS;
        element.hidden = false;

        if (!(options && options.persistent)) {
            hideTimer = setTimeout(hide, HIDE_AFTER_MS);
        }
    }

    function hide() {
        if (element) element.hidden = true;
    }

    App.ui.status = {
        KINDS,
        init,
        show,
        hide,
    };
})(window.App);
