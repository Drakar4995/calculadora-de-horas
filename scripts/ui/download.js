/**
 * Descarga de archivos generados en el navegador, sin servidor.
 * Crea un enlace temporal a un Blob y lo pulsa por código.
 */
(function (App) {
    'use strict';

    /**
     * Descarga un texto como archivo.
     * @param {string} fileName - Nombre del archivo ("copia.json").
     * @param {string} content - Contenido.
     * @param {string} mimeType - Tipo ("application/json", "text/csv;charset=utf-8").
     * @returns {boolean} false si el navegador no permite la descarga.
     */
    function downloadText(fileName, content, mimeType) {
        try {
            const url = URL.createObjectURL(new Blob([content], { type: mimeType }));
            const link = document.createElement('a');
            link.href = url;
            link.download = fileName;
            link.hidden = true;

            document.body.appendChild(link);
            link.click();
            link.remove();

            // Se libera la memoria del Blob cuando el navegador ya ha empezado la descarga.
            setTimeout(() => URL.revokeObjectURL(url), 1000);
            return true;
        } catch (error) {
            return false;
        }
    }

    App.ui.download = {
        downloadText,
    };
})(window.App);
