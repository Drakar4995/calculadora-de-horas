/**
 * Espacio de nombres global de la aplicación.
 *
 * Como la app se abre con doble clic (protocolo file://), no se pueden usar
 * módulos ES (import/export). En su lugar, cada archivo registra su
 * funcionalidad dentro de este único objeto global "App", evitando así
 * contaminar el ámbito global con muchas variables sueltas.
 *
 * Organización prevista:
 *   App.utils   → utilidades puras (horas, fechas...)
 *   App.logic   → reglas de negocio (día, semana)
 *   App.storage → persistencia en localStorage
 *   App.ui      → componentes de interfaz
 */
window.App = window.App || {
    utils: {},
    logic: {},
    storage: {},
    ui: {},
};
