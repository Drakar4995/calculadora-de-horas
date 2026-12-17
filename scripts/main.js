/**
 * Punto de entrada de la aplicación.
 * Se ejecuta cuando el HTML ya está cargado (script con "defer").
 *
 * Mantiene el estado de la aplicación y conecta la interfaz con la lógica
 * y el almacenamiento:
 *   interfaz → (cambio) → estado → guardar → calcular → interfaz
 */
(function (App) {
    'use strict';

    const { addDays, getMonday, getWeekdayIndex, parseISODate, toISODate } = App.utils.date;
    const { calculateWeek } = App.logic.week;
    const { calculateMonth } = App.logic.month;
    const {
        PUNCHES, LABELS: PUNCH_LABELS, applyPunch, canSkipLunch, canStartBreak, canUndoPunch,
        formatNow, getNextPunch, undoPunch,
    } = App.logic.punch;
    const { status } = App.ui;

    const DAYS_PER_WEEK = 7;
    const WORKING_DAYS_PER_WEEK = 5;
    const DAY_CHECK_INTERVAL_MS = 60 * 1000;

    const state = {
        settings: App.storage.loadSettings(),
        monday: getMonday(new Date()),
        week: null, // { targetOverrideMinutes, days } de la semana que se está viendo.
        view: 'week', // Pestaña visible: 'week' o 'month'.
        month: { year: new Date().getFullYear(), monthIndex: new Date().getMonth() },
        lastPunch: null, // { date: "YYYY-MM-DD", key, time } del último fichaje rápido (para Deshacer).
    };

    const TAB_IDS = Object.freeze({ week: 'tab-week', month: 'tab-month' });

    let weekView = null;
    let monthView = null;
    let tabs = null;
    let punchBar = null;

    function getWeekKey() {
        return toISODate(state.monday);
    }

    function calculate() {
        return calculateWeek(state.week.days, state.settings, {
            targetOverrideMinutes: state.week.targetOverrideMinutes,
        });
    }

    function getViewData() {
        return {
            monday: state.monday,
            today: new Date(),
            week: state.week,
            calculation: calculate(),
            settings: state.settings,
        };
    }

    /** Carga y muestra la semana que empieza en state.monday. */
    function showCurrentWeek() {
        state.week = App.storage.loadWeek(getWeekKey());
        weekView.showWeek(getViewData());
    }

    /** Calcula y muestra el mes de state.month (lee las semanas guardadas, no guarda nada). */
    function showCurrentMonth() {
        const { year, monthIndex } = state.month;
        const month = calculateMonth(year, monthIndex, (weekKey) => App.storage.loadWeek(weekKey), state.settings);
        monthView.show(month, new Date());
    }

    /** Refresca el mes (si está visible) y la barra "Hoy" tras cambiar la configuración o importar. */
    function refreshVisibleView() {
        if (state.view === 'month') showCurrentMonth();
        refreshPunchBar();
    }

    // ---- Fichaje rápido (barra "Hoy") ----

    /**
     * Datos del día de hoy. Si hoy es de la semana que se está viendo se usa
     * el estado en memoria; si no, se lee del almacenamiento.
     * @returns {{date: Date, dateKey: string, weekKey: string, index: number, isViewedWeek: boolean, week: Object}|null}
     *          null en fin de semana.
     */
    function getTodayContext() {
        const date = new Date();
        const index = getWeekdayIndex(date);
        if (index >= WORKING_DAYS_PER_WEEK) return { date, index, week: null };

        const weekKey = toISODate(getMonday(date));
        const isViewedWeek = weekKey === getWeekKey();
        const week = isViewedWeek ? state.week : App.storage.loadWeek(weekKey);
        return { date, dateKey: toISODate(date), weekKey, index, isViewedWeek, week };
    }

    function refreshPunchBar() {
        const today = getTodayContext();
        if (!today.week) {
            punchBar.update({ date: today.date, day: null, dayCalc: null, undo: null });
            return;
        }

        const calculation = calculateWeek(today.week.days, state.settings, {
            targetOverrideMinutes: today.week.targetOverrideMinutes,
        });
        const { lastPunch } = state;
        const day = today.week.days[today.index];
        const canUndo = lastPunch && lastPunch.date === today.dateKey && canUndoPunch(day, lastPunch.key, lastPunch.time);

        punchBar.update({
            date: today.date,
            day,
            dayCalc: calculation.days[today.index],
            undo: canUndo ? lastPunch : null,
        });
    }

    /** Guarda el día de hoy cambiado y refresca todo lo que lo muestra. */
    function saveToday(today, newDay) {
        const week = { ...today.week, days: today.week.days.map((day, index) => (index === today.index ? newDay : day)) };

        if (!App.storage.saveWeek(today.weekKey, week)) {
            status.show('No se ha podido guardar el fichaje. Comprueba el espacio del navegador.', status.KINDS.ERROR);
            return false;
        }

        if (today.isViewedWeek) {
            // Se reconstruye la semana para que la tarjeta de hoy muestre la nueva hora.
            state.week = week;
            weekView.showWeek(getViewData());
        }
        if (state.view === 'month') showCurrentMonth();
        return true;
    }

    /** Indica si el fichaje pedido es uno de los que la barra ofrece ahora mismo. */
    function isPunchAllowed(day, dayCalc, key) {
        if (key === PUNCHES.BREAK_START) return canStartBreak(day);
        if (key === PUNCHES.EXIT && canSkipLunch(day, dayCalc.result.lunchRequired)) return true;
        return key === getNextPunch(day);
    }

    function handlePunch(key) {
        const today = getTodayContext();
        if (!today.week) return;

        const calculation = calculateWeek(today.week.days, state.settings, {
            targetOverrideMinutes: today.week.targetOverrideMinutes,
        });
        const dayCalc = calculation.days[today.index];
        if (dayCalc.isDayOff || !isPunchAllowed(today.week.days[today.index], dayCalc, key)) {
            refreshPunchBar();
            return;
        }

        const time = formatNow(today.date);
        if (saveToday(today, applyPunch(today.week.days[today.index], key, time))) {
            state.lastPunch = { date: today.dateKey, key, time };
            status.show(`Has fichado ${PUNCH_LABELS[key].noun} a las ${time}.`);
        }
        refreshPunchBar();
    }

    function handleUndoPunch() {
        const today = getTodayContext();
        const { lastPunch } = state;
        if (!today.week || !lastPunch || lastPunch.date !== today.dateKey) return;

        const newDay = undoPunch(today.week.days[today.index], lastPunch.key, lastPunch.time);
        if (newDay && saveToday(today, newDay)) {
            state.lastPunch = null;
            status.show(`Se ha deshecho ${PUNCH_LABELS[lastPunch.key].noun} de las ${lastPunch.time}.`);
        }
        refreshPunchBar();
    }

    /** @param {number} offset - -1 mes anterior, 1 siguiente, 0 mes actual. */
    function handleNavigateMonth(offset) {
        const base = offset === 0
            ? new Date()
            : new Date(state.month.year, state.month.monthIndex + offset, 1);
        state.month = { year: base.getFullYear(), monthIndex: base.getMonth() };
        showCurrentMonth();
    }

    /** Abre en la pestaña "Semana" la semana elegida en la vista mensual. */
    function handleOpenWeek(weekKey) {
        state.monday = parseISODate(weekKey);
        showCurrentWeek();
        tabs.select(TAB_IDS.week, { focus: true });
    }

    function handleTabChange(tabId) {
        state.view = tabId === TAB_IDS.month ? 'month' : 'week';
        if (state.view === 'month') showCurrentMonth();
    }

    /** Guarda la semana que se está viendo y refresca los resultados. */
    function saveAndRefresh() {
        if (!App.storage.saveWeek(getWeekKey(), state.week)) {
            status.show('No se han podido guardar los cambios. Comprueba el espacio del navegador.', status.KINDS.ERROR);
        }
        weekView.update(getViewData());
        refreshPunchBar();
    }

    function handleDayChange(index, changes) {
        state.week.days[index] = { ...state.week.days[index], ...changes };
        saveAndRefresh();
    }

    function handleWeekTargetChange(minutes) {
        state.week.targetOverrideMinutes = minutes;
        saveAndRefresh();
    }

    /** @param {number} offset - -1 semana anterior, 1 siguiente, 0 semana actual. */
    function handleNavigate(offset) {
        state.monday = offset === 0
            ? getMonday(new Date())
            : addDays(state.monday, offset * DAYS_PER_WEEK);
        showCurrentWeek();
    }

    function saveSettings(settings) {
        if (!App.storage.saveSettings(settings)) {
            status.show('No se ha podido guardar la configuración. Comprueba el espacio del navegador.', status.KINDS.ERROR);
            return false;
        }

        state.settings = App.storage.loadSettings();
        weekView.update(getViewData());
        refreshVisibleView();
        status.show('Configuración guardada.');
        return true;
    }

    // ---- Copia de seguridad ----

    function exportFile(fileName, content, mimeType) {
        if (!App.ui.download.downloadText(fileName, content, mimeType)) {
            status.show('Este navegador no permite descargar el archivo.', status.KINDS.ERROR);
        }
    }

    function handleExportJson() {
        const backup = App.logic.backup.createBackup({
            settings: state.settings,
            weeks: App.storage.loadAllWeeks(),
            exportedAt: new Date(),
        });
        exportFile(`calculadora-horas-copia-${toISODate(new Date())}.json`,
            JSON.stringify(backup, null, 2), 'application/json');
    }

    function handleExportCsv() {
        const csv = App.logic.csv.buildWeeksCsv(App.storage.loadAllWeeks(), state.settings);
        // El BOM inicial hace que Excel reconozca las tildes (UTF-8).
        exportFile(`calculadora-horas-${toISODate(new Date())}.csv`, `\uFEFF${csv}`, 'text/csv;charset=utf-8');
    }

    /** Valida el archivo elegido y devuelve el resumen y la función que lo importa. */
    function handlePrepareImport(text) {
        const { backup, error } = App.logic.backup.parseBackup(text);
        if (error) return { summary: null, error, apply: null };

        const summary = App.logic.backup.summarizeImport(backup, App.storage.listWeekKeys());

        function apply() {
            if (!App.storage.importBackup(backup)) {
                status.show('No se ha podido importar toda la copia. Comprueba el espacio del navegador.', status.KINDS.ERROR);
                return false;
            }
            state.settings = App.storage.loadSettings();
            showCurrentWeek();
            refreshVisibleView();
            status.show(`Copia importada: ${summary.totalWeeks} ${summary.totalWeeks === 1 ? 'semana' : 'semanas'}.`);
            return true;
        }

        return { summary, error: null, apply };
    }

    function warnIfNotPersistent() {
        if (!App.storage.isPersistent()) {
            status.show(
                'Este navegador no permite guardar datos: se perderán al cerrar la página.',
                status.KINDS.WARNING,
                { persistent: true }
            );
        }
    }

    function init() {
        status.init(document.getElementById('app-status'));
        App.ui.theme.initThemeToggle(document.getElementById('theme-toggle'));
        App.ui.settingsDialog.init({
            dialog: document.getElementById('settings-dialog'),
            openButton: document.getElementById('settings-open'),
            getSettings: () => state.settings,
            onSave: saveSettings,
        });
        App.ui.backupPanel.init({
            dialog: document.getElementById('settings-dialog'),
            onExportJson: handleExportJson,
            onExportCsv: handleExportCsv,
            onPrepareImport: handlePrepareImport,
        });

        weekView = App.ui.weekView.init({
            container: document.getElementById('week'),
            onNavigate: handleNavigate,
            onDayChange: handleDayChange,
            onWeekTargetChange: handleWeekTargetChange,
        });

        monthView = App.ui.monthView.init({
            container: document.getElementById('month'),
            onNavigate: handleNavigateMonth,
            onOpenWeek: handleOpenWeek,
        });
        tabs = App.ui.tabs.initTabs(document.querySelector('.view-tabs'), handleTabChange);
        punchBar = App.ui.punchBar.init({
            container: document.getElementById('punch'),
            onPunch: handlePunch,
            onUndo: handleUndoPunch,
        });

        showCurrentWeek();
        refreshPunchBar();
        warnIfNotPersistent();

        // Si la página sigue abierta al cambiar de día, la barra "Hoy" pasa al día nuevo.
        let shownDay = toISODate(new Date());
        setInterval(() => {
            const currentDay = toISODate(new Date());
            if (currentDay !== shownDay) {
                shownDay = currentDay;
                refreshPunchBar();
            }
        }, DAY_CHECK_INTERVAL_MS);
    }

    init();
})(window.App);
