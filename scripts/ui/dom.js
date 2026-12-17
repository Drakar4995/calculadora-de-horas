/**
 * Ayudantes para crear elementos del DOM sin repetir código.
 *
 * Todo el texto se asigna con textContent (nunca con innerHTML), así lo que
 * escriba el usuario nunca se interpreta como HTML.
 */
(function (App) {
    'use strict';

    /**
     * Crea un elemento.
     *
     * @param {string} tag - Etiqueta HTML ("div", "input"...).
     * @param {Object} [options]
     * @param {string} [options.className]
     * @param {string} [options.text] - Texto del elemento.
     * @param {Object<string, string>} [options.attrs] - Atributos (id, type, for...).
     * @param {Array<Node|null|false>} [children] - Hijos; se ignoran null y false.
     * @returns {HTMLElement}
     */
    function createElement(tag, options, children) {
        const { className, text, attrs } = options || {};
        const element = document.createElement(tag);

        if (className) element.className = className;
        if (text !== undefined) element.textContent = text;
        if (attrs) {
            Object.entries(attrs).forEach(([name, value]) => element.setAttribute(name, value));
        }
        (children || []).forEach((child) => {
            if (child) element.appendChild(child);
        });

        return element;
    }

    /**
     * Muestra u oculta el mensaje de error de un campo y marca el campo como no válido.
     * @param {HTMLInputElement} input
     * @param {HTMLElement} errorElement
     * @param {string|null} message
     */
    function setFieldError(input, errorElement, message) {
        input.setAttribute('aria-invalid', message ? 'true' : 'false');
        errorElement.textContent = message || '';
        errorElement.hidden = !message;
    }

    App.ui.dom = {
        createElement,
        setFieldError,
    };
})(window.App);
