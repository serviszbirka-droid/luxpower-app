"use strict";
// Демонстрационный режим: приложение работает без входа и без сети на встроенных данных.
// Модуль подменяет ответы сервера производителя: те же адреса и те же поля, но всё считается здесь же.
// Станция в демо — дом с инвертором на 6 кВт, аккумулятором 10,24 кВт·ч и солнечными панелями.
// Запись настроек имитируется: значение запоминается до выхода из демо и никуда не отправляется.
(function () {
  const SERIAL = "DEMO000001", STEP = 5;                       // шаг модели — 5 минут
  const SETTINGS = {"BIT_AC_CHARGE_TYPE": 1, "BIT_GENERATOR_CHARGE_TYPE": 1, "FUNC_FEED_IN_GRID_EN": false, "FUNC_FORCED_DISCHG_EN": false, "FUNC_SNA_BAT_DISCHARGE_CONTROL": true, "FUNC_TAKE_LOAD_TOGETHER": true, "HOLD_AC_CHARGE_BATTERY_CURRENT": "65", "HOLD_AC_CHARGE_END_BATTERY_SOC": "100", "HOLD_AC_CHARGE_END_BATTERY_VOLTAGE": "48", "HOLD_AC_CHARGE_START_BATTERY_SOC": "20", "HOLD_AC_CHARGE_START_BATTERY_VOLTAGE": "46.4", "HOLD_BATTERY_WARNING_SOC": "20", "HOLD_BATTERY_WARNING_VOLTAGE": "44", "HOLD_DISCHG_CUT_OFF_SOC_EOD": "15", "HOLD_FEED_IN_GRID_POWER_PERCENT": "0", "HOLD_FORCED_CHG_SOC_LIMIT": "100", "HOLD_FORCED_DISCHG_POWER_CMD": "0", "HOLD_FORCED_DISCHG_SOC_LIMIT": "15", "HOLD_LEAD_ACID_CHARGE_RATE": "100", "HOLD_LEAD_ACID_CHARGE_VOLT_REF": "57.4", "HOLD_LEAD_ACID_DISCHARGE_CUT_OFF_VOLT": "42", "HOLD_LEAD_ACID_DISCHARGE_RATE": "100", "HOLD_MAX_GENERATOR_INPUT_POWER": "7370", "HOLD_ON_GRID_EOD_VOLTAGE": "42", "HOLD_SOC_LOW_LIMIT_EPS_DISCHG": "15", "HOLD_SYSTEM_CHARGE_SOC_LIMIT": "100", "HOLD_SYSTEM_CHARGE_VOLT_LIMIT": "59.5", "OFF_GRID_HOLD_GEN_CHG_END_SOC": "100", "OFF_GRID_HOLD_GEN_CHG_END_VOLT": "48", "OFF_GRID_HOLD_GEN_CHG_START_SOC": "20", "OFF_GRID_HOLD_GEN_CHG_START_VOLT": "46.4", "OFF_GRID_HOLD_MAX_GEN_CHG_BAT_CURR": "30", "_12K_HOLD_CHARGE_FIRST_VOLT": "59.5", "_12K_HOLD_GEN_COOL_DOWN_TIME": "0", "_12K_HOLD_STOP_DISCHG_VOLT": "42", "HOLD_AC_CHARGE_START_HOUR": "23", "HOLD_AC_CHARGE_START_MINUTE": "00", "HOLD_AC_CHARGE_END_HOUR": "07", "HOLD_AC_CHARGE_END_MINUTE": "00", "HOLD_AC_CHARGE_START_HOUR_1": "00", "HOLD_AC_CHARGE_START_MINUTE_1": "00", "HOLD_AC_CHARGE_END_HOUR_1": "00", "HOLD_AC_CHARGE_END_MINUTE_1": "00", "HOLD_AC_CHARGE_START_HOUR_2": "00", "HOLD_AC_CHARGE_START_MINUTE_2": "00", "HOLD_AC_CHARGE_END_HOUR_2": "00", "HOLD_AC_CHARGE_END_MINUTE_2": "00", "HOLD_FORCED_DISCHARGE_START_HOUR": "00", "HOLD_FORCED_DISCHARGE_START_MINUTE": "00", "HOLD_FORCED_DISCHARGE_END_HOUR": "00", "HOLD_FORCED_DISCHARGE_END_MINUTE": "00", "HOLD_FORCED_DISCHARGE_START_HOUR_1": "00", "HOLD_FORCED_DISCHARGE_START_MINUTE_1": "00", "HOLD_FORCED_DISCHARGE_END_HOUR_1": "00", "HOLD_FORCED_DISCHARGE_END_MINUTE_1": "00", "HOLD_FORCED_DISCHARGE_START_HOUR_2": "00", "HOLD_FORCED_DISCHARGE_START_MINUTE_2": "00", "HOLD_FORCED_DISCHARGE_END_HOUR_2": "00", "HOLD_FORCED_DISCHARGE_END_MINUTE_2": "00", "HOLD_AC_FIRST_START_HOUR": "00", "HOLD_AC_FIRST_START_MINUTE": "00", "HOLD_AC_FIRST_END_HOUR": "00", "HOLD_AC_FIRST_END_MINUTE": "00", "HOLD_AC_FIRST_START_HOUR_1": "00", "HOLD_AC_FIRST_START_MINUTE_1": "00", "HOLD_AC_FIRST_END_HOUR_1": "00", "HOLD_AC_FIRST_END_MINUTE_1": "00", "HOLD_AC_FIRST_START_HOUR_2": "00", "HOLD_AC_FIRST_START_MINUTE_2": "00", "HOLD_AC_FIRST_END_HOUR_2": "00", "HOLD_AC_FIRST_END_MINUTE_2": "00", "HOLD_GEN_START_HOUR_1": "00", "HOLD_GEN_START_MINUTE_1": "00", "HOLD_GEN_END_HOUR_1": "00", "HOLD_GEN_END_MINUTE_1": "00", "HOLD_GEN_START_HOUR_2": "00", "HOLD_GEN_START_MINUTE_2": "00", "HOLD_GEN_END_HOUR_2": "00", "HOLD_GEN_END_MINUTE_2": "00", "HOLD_MODEL_rule": 1, "FUNC_BATTERY_BACKUP_CTRL": false};                               // настройки инвертора в том виде, в каком их отдаёт сервер
  const state = { outage: false, since: 0, values: Object.assign({}, SETTINGS) };
  const pad = (n) => String(n).padStart(2, "0");
  const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  // псевдослучайность, зависящая только от дня: один и тот же день всегда выглядит одинаково
  const noise = (seed) => { const x = Math.sin(seed * 12.9898) * 43758.5453; return x - Math.floor(x); };
  const daySeed = (d) => d.getFullYear() * 400 + d.getMonth() * 32 + d.getDate();

  // Сутки дома по минутам: нагрузка, солнце, аккумулятор, сеть. outage — [начало, конец] в минутах или null.
  function simulate(date, outage) {
    const seed = daySeed(date), sun = 0.55 + noise(seed) * 0.45, pts = [];
    let soc = 58 + Math.round(noise(seed + 1) * 12);
    const WH = 10240;
    for (let m = 0; m < 1440; m += STEP) {
      const h = m / 60, wob = noise(seed * 7 + m) - 0.5;
      let load = 330 + wob * 90;
      load += 900 * Math.exp(-((h - 7.6) ** 2) / 0.6) + 1500 * Math.exp(-((h - 19.4) ** 2) / 1.6) + 500 * Math.exp(-((h - 13.2) ** 2) / 0.8);
      if (noise(seed * 3 + Math.floor(m / 30)) > 0.93) load += 1700;        // чайник, духовка
      load = Math.round(load);
      const pv = h > 7.3 && h < 16.7 ? Math.round(Math.max(0, Math.sin(((h - 7.3) / 9.4) * Math.PI)) * 3300 * sun * (0.9 + wob * 0.2)) : 0;
      const off = !!(outage && m >= outage[0] && m < outage[1]);
      let bat = 0, grid = 0;                                   // bat > 0 — разряд, < 0 — заряд; grid > 0 — взято из сети
      const net = pv - load;
      if (net > 0) { bat = soc < 100 ? -Math.min(net, 3000) : 0; }
      else if (off) bat = -net;
      else if (h >= 17 && h < 23 && soc > 30) bat = Math.min(-net, 3000), grid = -net - bat;
      else { grid = -net; if (h < 6 && soc < 60) { bat = -1500; grid += 1500; } }   // ночью аккумулятор подзаряжается от сети
      soc = Math.max(5, Math.min(100, soc - (bat * STEP / 60) / WH * 100));
      pts.push({ m, load, pv, bat: Math.round(bat), grid: Math.round(grid), soc: Math.round(soc), off });
    }
    return pts;
  }
  // отключения сети в журнале: три и девять дней назад
  function outageOf(date) {
    const days = Math.round((new Date(new Date().setHours(0, 0, 0, 0)) - new Date(new Date(date).setHours(0, 0, 0, 0))) / 86400000);
    return days === 3 ? [1150, 1225] : days === 9 ? [820, 935] : null;
  }
  const cache = {};
  function day(date) {
    const key = ymd(date);
    if (!cache[key]) cache[key] = simulate(date, outageOf(date));
    return cache[key];
  }
  const nowIndex = () => Math.min(287, Math.floor((new Date().getHours() * 60 + new Date().getMinutes()) / STEP));
  // точки дня в формате сервера; для сегодняшнего дня — только до текущей минуты
  function dayPoints(date) {
    const today = ymd(date) === ymd(new Date()), pts = day(date), upto = today ? nowIndex() + 1 : pts.length, k = ymd(date);
    return pts.slice(0, upto).map((p) => ({ time: `${k} ${pad(Math.floor(p.m / 60))}:${pad(p.m % 60)}:00`, solarPv: p.pv, gridPower: -p.grid, batteryDischarging: p.bat, consumption: p.load, soc: p.soc }));
  }
  // суммы за день в единицах сервера (0,1 кВт·ч)
  function sums(date, upto) {
    const pts = day(date).slice(0, upto === undefined ? 288 : upto), k = STEP / 60 / 100, s = { pv: 0, imp: 0, use: 0, chg: 0, dis: 0 };
    for (const p of pts) { s.pv += p.pv * k; s.imp += p.grid * k; s.use += p.load * k; if (p.bat < 0) s.chg -= p.bat * k; else s.dis += p.bat * k; }
    for (const x in s) s[x] = Math.round(s[x]);
    return s;
  }
  function runtime() {
    const p = Object.assign({}, day(new Date())[nowIndex()]), jit = Math.round((noise(Date.now() / 20000 | 0) - 0.5) * 40);
    p.load = Math.max(120, p.load + jit);
    if (state.outage) { p.pv = 0; p.grid = 0; p.bat = p.load; p.off = true; p.soc = Math.max(20, 78 - Math.floor((Date.now() - state.since) / 240000)); }
    else if (p.grid > 0) p.grid = Math.max(0, p.grid + jit);
    return {
      success: true, lost: false, hasRuntimeData: true, serialNum: SERIAL, status: p.off ? 0x40 : 0x10, pvStringNumber: 2,
      vacr: p.off ? 0 : 2310 + Math.round(noise(Date.now() / 30000 | 0) * 50), fac: p.off ? 0 : 4998 + Math.round(noise(Date.now() / 9000 | 0) * 6),
      ppv1: Math.round(p.pv * 0.58), ppv2: Math.round(p.pv * 0.42), ppv3: 0, ppv: p.pv, vpv1: p.pv > 0 ? 3215 : 0, vpv2: p.pv > 0 ? 3050 : 0, vpv3: 0,
      pCharge: p.bat < 0 ? -p.bat : 0, pDisCharge: p.bat > 0 ? p.bat : 0, pToUser: p.grid, pToGrid: 0, peps: p.off ? p.load : 0, consumptionPower: p.load,
      soc: p.soc, vBat: 500 + Math.round(p.soc * 0.38), tinner: 34, tradiator1: 38, tradiator2: 37, faultCode: 0, warningCode: 0,
      deviceTime: `${ymd(new Date())} ${pad(new Date().getHours())}:${pad(new Date().getMinutes())}:${pad(new Date().getSeconds())}`,
    };
  }
  function energy() {
    const t = sums(new Date(), nowIndex() + 1);
    return { success: true, todayYielding: t.pv, todayImport: t.imp, todayUsage: t.use, todayCharging: t.chg, todayDischarging: t.dis, todayExport: 0,
      totalYielding: 38420 + t.pv, totalImport: 21760 + t.imp, totalUsage: 52310 + t.use, totalCharging: 17540 + t.chg, totalDischarging: 16880 + t.dis, totalExport: 0 };
  }
  function month(year, mon) {
    const days = new Date(year, mon, 0).getDate(), rows = [], today = new Date();
    for (let d = 1; d <= days; d++) {
      const date = new Date(year, mon - 1, d);
      if (date > today) { rows.push({ day: d, eToUserDay: 0, eConsumptionDay: 0 }); continue; }
      const s = sums(date);
      rows.push({ day: d, eToUserDay: s.imp, eConsumptionDay: s.use, ePv1Day: Math.round(s.pv * 0.58), ePv2Day: Math.round(s.pv * 0.42) });
    }
    return { success: true, data: rows };
  }
  const row = () => ({ serialNum: SERIAL, datalogSn: "DEMO000000", deviceTypeText: "SNA 6K", plantName: "Demo", batteryType: "LITHIUM", powerRatingText: "6kW", sohText: "100%", batCapacity: "200", batParallelNum: 1, pvStringNumber: 2, lost: false });

  function answer(path, form) {
    // контакты техподдержки в демо — заведомо вымышленные
    if (path.endsWith("/api/login")) return { success: true, techInfo: { techInfoType1: "WHATSAPP_ID", techInfo1: "+380000000000", techInfoType2: "EMAIL", techInfo2: "support@example.com", techInfoCount: 2 } };
    if (path.includes("inverter/list") || path.includes("inverterOverview")) return { success: true, rows: [row()] };
    if (path.includes("refreshInputData")) return { success: true };
    if (path.includes("getInverterRuntime")) return runtime();
    if (path.includes("getInverterEnergyInfo")) return energy();
    if (path.includes("dayMultiLine")) return { success: true, data: dayPoints(new Date(form.dateText + "T12:00:00")) };
    if (path.includes("monthColumn")) return month(+form.year, +form.month);
    if (path.includes("/web/analyze/data/")) return { success: true, rows: [{ bmsMaxCellTemp: "24.6", bmsCycleCnt: "182" }] };
    if (path.includes("remoteRead/read")) return +form.startRegister === 0 ? Object.assign({ success: true, inverterSn: SERIAL }, state.values) : { success: true, inverterSn: SERIAL };
    // запись настроек: значение запоминается здесь и никуда не уходит
    if (path.endsWith("remoteSet/write")) { state.values[form.holdParam] = form.valueText; return { success: true }; }
    if (path.endsWith("remoteSet/functionControl")) { state.values[form.functionParam] = form.enable === "true"; return { success: true }; }
    if (path.endsWith("remoteSet/bitParamControl")) { state.values[form.bitParam] = +form.value; return { success: true }; }
    if (path.endsWith("remoteSet/writeTime")) { state.values[form.timeParam.replace("_TIME", "_HOUR")] = pad(+form.hour); state.values[form.timeParam.replace("_TIME", "_MINUTE")] = pad(+form.minute); return { success: true }; }
    return { success: true, rows: [], data: [] };
  }
  // страница настроек этой «модели»: перечень параметров, как на странице сервера
  function pageHtml() {
    let html = "<html><body>";
    for (const k of Object.keys(SETTINGS)) {
      if (k.startsWith("FUNC_")) html += `<div class="paramSetHolder" functionParam="${k}"><label>${k}</label></div>`;
      else if (k.startsWith("BIT_")) html += `<select bitParam="${k}">${[0, 1, 2, 3, 4, 5].map((v) => `<option value="${v}">${v}</option>`).join("")}</select>`;
      else if (/_HOUR(_\d)?$/.test(k)) html += `<button timeParam="${k.replace("_HOUR", "_TIME")}"></button>`;
      else if (!/_MINUTE(_\d)?$/.test(k)) html += `<input holdParam="${k}">`;
    }
    return html + "</body></html>";
  }
  window.DemoPortal = {
    serial: SERIAL,
    account: () => ({ demo: true, server: "eu", user: "demo", pass: "demo", serial: SERIAL, model: "SNA 6K", plant: "", lithium: true, ratedW: 6000, soh: 100, guessKwh: 10.24 }),
    call: (path, form) => new Promise((resolve) => setTimeout(() => resolve({ ok: true, status: 200, location: "", body: JSON.stringify(answer(path, form || {})) }), 120)),
    page: () => Promise.resolve(pageHtml()),
    dayPoints,
    get outage() { return state.outage; },
    set outage(v) { state.outage = !!v; state.since = Date.now(); },
  };
})();
