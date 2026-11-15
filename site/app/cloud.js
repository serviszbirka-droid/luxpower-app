"use strict";
// Данные и настройки приложения.
// Показания берутся с сервера производителя инвертора; свежий замер запрашивается примерно раз в 30 секунд.
// Сеть — через оболочку window.Native: браузеру запросы к чужому сайту недоступны.
(function () {
  const N = window.Native;
  if (!N) return;
  const $ = (s) => document.querySelector(s);
  const t = window.t;
  const SERVERS = ["eu", "as", "us", "na", "af", "sea", "server"];
  const TICK_MS = 5000;           // как часто проверяем, не пора ли опросить сервер
  const CLOUD_MS = 30000;         // опрос облака: запрос свежего замера и чтение
  const SLOW_MS = 300000;         // счётчики, график, месяц
  // registration — показывать ли кнопку «Создать учётную запись». Выключено до появления собственного кода установщика:
  // портал не создаёт учётную запись без действующего кода, а с чужим кодом станции покупателей видит посторонний продавец.
  // installerCode — код установщика, который подставляется при регистрации новых владельцев (пусто — владелец вводит сам).
  // ownInstaller — код принадлежит разработчику приложения. Пока код чужой, удалённая поддержка установщика по умолчанию выключена:
  // иначе посторонняя компания получает удалённый доступ к инверторам покупателей.
  const DEV = { appName: "Monitor for LuxPower", registration: false, installerCode: "", ownInstaller: false, name: "serviszbirka-droid", github: "https://github.com/serviszbirka-droid", email: "serviszbirka@gmail.com", phone: "+380960019913" };

  // ---------------------------------------------------------------- настройки приложения
  // Значения по умолчанию — обычный тариф для населения Украины; владелец может изменить любое.
  const DEFAULTS = {
    lang: "uk", accepted: false,
    demo: false,                // демонстрационный режим: встроенные данные, без входа и без сети
    showCost: true, tariffMode: "base", priceBase: 4.32, priceElectro: 2.64, electroLimit: 2000,
    batteryKwh: 5.12, cutoff: 15, overloadW: 5500,
    orient: "portrait", keepOn: true, nightDim: false,
    solar: "auto",              // солнечные панели: auto — показывать, если инвертор хоть раз сообщил о генерации; on / off — всегда / никогда
    capSerial: "",              // серийный номер инвертора, для которого владелец подтвердил ёмкость аккумулятора
    pvSeen: false,              // панели замечены (напряжение на входе или ненулевая выработка)
  };
  const LIMITS = { priceBase: [0.01, 100], priceElectro: [0.01, 100], electroLimit: [1, 100000], batteryKwh: [0.5, 500], cutoff: [0, 90], overloadW: [100, 200000] };
  const CHOICES = { lang: ["uk", "ru", "en"], tariffMode: ["base", "electro"], orient: ["portrait", "portrait_flip", "landscape", "landscape_flip", "auto"], solar: ["auto", "on", "off"] };
  const readJson = (text, fallback) => { try { const v = JSON.parse(text); return v === null || v === undefined ? fallback : v; } catch (e) { return fallback; } };
  // Сохранённые настройки проверяются при каждом запуске: испорченное или устаревшее значение заменяется значением по умолчанию.
  function sanitize(raw) {
    const out = Object.assign({}, DEFAULTS);
    if (!raw || typeof raw !== "object") return out;
    for (const k of Object.keys(DEFAULTS)) {
      const v = raw[k], d = DEFAULTS[k];
      if (typeof v !== typeof d) continue;
      if (LIMITS[k] && !(Number.isFinite(v) && v >= LIMITS[k][0] && v <= LIMITS[k][1])) continue;
      if (CHOICES[k] && !CHOICES[k].includes(v)) continue;
      out[k] = v;
    }
    return out;
  }
  let S = sanitize(readJson(N.getSettings(), {}));
  const validAcc = (a) => a && typeof a === "object" && SERVERS.includes(a.server) && typeof a.user === "string" && a.user && typeof a.pass === "string" && a.pass;
  let acc = readJson(N.loadAccount(), null);
  if (!validAcc(acc)) acc = null;
  const DEMO = S.demo && !!window.DemoPortal;
  if (DEMO) acc = window.DemoPortal.account();
  const saveSettings = () => { N.setSettings(JSON.stringify(S)); N.applySettings(); };

  // Стоимость отключена — убираем экран «Стоимость» и его вкладку ещё до запуска страницы.
  const costShown = S.showCost;
  if (!costShown) {
    const all = [...document.querySelectorAll(".page")], pg = $("#costRate") && $("#costRate").closest(".page"), tab = document.querySelectorAll("#tabs button")[all.indexOf(pg)];
    if (pg) { pg.remove(); if (tab) tab.remove(); }
    const st = document.createElement("style");
    st.textContent = ".tabs { grid-template-columns: repeat(6, 1fr) !important; } .tab-pill { width: calc(100% / 6) !important; }";
    document.head.appendChild(st);
  }
  const reopenSettings = () => { sessionStorage.setItem("openSettings", "1"); location.reload(); };

  // ---------------------------------------------------------------- сеть
  let seq = 0;
  const waiting = {};
  window.__native = (id, res) => { const w = waiting[id]; delete waiting[id]; if (w) w(readJson(res, { ok: false, error: "bad" })); };
  const native = (fn, ...args) => new Promise((resolve) => {
    const id = ++seq; waiting[id] = resolve;
    setTimeout(() => { if (waiting[id]) { delete waiting[id]; resolve({ ok: false, error: "timeout" }); } }, 45000);
    try { N[fn](id, ...args); } catch (e) { delete waiting[id]; resolve({ ok: false, error: "bridge" }); }
  });
  // в демо-режиме оболочка и сеть не используются вовсе: отвечает встроенная модель станции
  const call = (server, path, form) => (DEMO ? window.DemoPortal.call(path, form) : native("request", server, path, form ? new URLSearchParams(form).toString() : ""));
  class NetError extends Error {}
  class AuthError extends Error {}
  class ApiError extends Error {}

  async function loginOn(server, user, pass) {
    const r = await call(server, "/web/login", { account: user, password: pass });
    if (!r.ok) throw new NetError(r.error);
    // успех — перенаправление не на страницу входа; неудача — снова форма входа
    return r.status === 302 && !/login/i.test(r.location || "");
  }
  const unlogged = (r, body) => r.status === 401 || r.status === 403 || ((r.status === 301 || r.status === 302) && /login/i.test(r.location || "")) || (body && body.msg === "UNLOGIN_ERROR");
  let lastRelogin = 0;
  async function relogin() {
    if (Date.now() - lastRelogin < 60000) throw new AuthError("session");   // не чаще одного повторного входа в минуту
    lastRelogin = Date.now();
    if (!(await loginOn(acc.server, acc.user, acc.pass))) throw new AuthError("password");
  }
  async function api(path, form, retry = true) {
    const r = await call(acc.server, path, form);
    if (!r.ok) throw new NetError(r.error);
    const body = readJson(r.body, null);
    if (unlogged(r, body)) {
      if (!retry) throw new AuthError("session");
      await relogin();
      return api(path, form, false);
    }
    if (r.status >= 500) throw new NetError("server " + r.status);
    if (!body || typeof body !== "object") throw new NetError("bad");
    return body;
  }
  // страница портала (HTML) — нужна только разделу настроек инвертора
  async function page(path, retry = true) {
    if (DEMO) return window.DemoPortal.page();
    const r = await native("requestPage", acc.server, path);
    if (!r.ok) throw new NetError(r.error);
    if ((r.status === 301 || r.status === 302) && !/login/i.test(r.location || "")) {
      const m = /\/WManage(\/[^;?#]*)/.exec(r.location || "");
      if (m && retry) return page(m[1], false);
    }
    if (unlogged(r, null) || /name="password"/i.test(r.body || "")) {
      if (!retry) throw new AuthError("session");
      await relogin();
      return page(path, false);
    }
    if (r.status !== 200 || !r.body) throw new NetError("bad");
    return r.body;
  }

  // ---------------------------------------------------------------- вход и первичная настройка
  async function signIn(user, pass, server, step) {
    const list = server === "auto" ? SERVERS : [server];
    let found = null, netFails = 0;
    for (const sv of list) {
      step(t("login.step.server", { name: t("server." + sv) }));
      try { if (await loginOn(sv, user, pass)) { found = sv; break; } } catch (e) { netFails++; }
    }
    if (!found) throw netFails === list.length ? new NetError("offline") : new AuthError("password");
    acc = { server: found, user, pass };
    step(t("login.step.search"));
    const inv = await api("/web/config/inverter/list", { page: 1, rows: 50 });
    const rows = (inv.rows || []).filter((r) => r && /^[A-Za-z0-9]{10}$/.test(r.serialNum || ""));
    if (!rows.length) { acc = null; throw new ApiError("noinverter"); }
    return rows;
  }
  // Оценка ёмкости по одному дню истории: сколько энергии прошло через аккумулятор, пока заряд изменился на N процентов.
  // Берутся только длинные непрерывные участки (изменение заряда от 12 %), иначе погрешность слишком велика.
  function capacityFromDay(pts) {
    const out = [], ts = (p) => new Date(p.time.replace(" ", "T")).getTime();
    for (const dir of [1, -1]) {                                // 1 — разряд, −1 — заряд
      let i = 0;
      while (i < pts.length) {
        if (!(num(pts[i].batteryDischarging) * dir > 80)) { i++; continue; }
        let j = i, wh = 0;
        while (j + 1 < pts.length && num(pts[j + 1].batteryDischarging) * dir > 80) {
          const hours = Math.min(600000, Math.max(0, ts(pts[j + 1]) - ts(pts[j]))) / 3600000;
          wh += Math.abs(num(pts[j].batteryDischarging) + num(pts[j + 1].batteryDischarging)) / 2 * hours;
          j++;
        }
        const a = num(pts[i].soc), b = num(pts[j].soc), delta = (a - b) * dir;
        // заряд выше 95 % идёт с балансировкой и для оценки не годится; при заряде учитываем потери около 4 %
        if (delta >= 12 && Math.max(a, b) <= 96 && Math.min(a, b) >= 5) { const kwh = wh * (dir === 1 ? 1 : 0.96) / (delta / 100) / 1000; if (kwh > 0.5 && kwh < 500) out.push(kwh); }
        i = j + 1;
      }
    }
    return out;
  }
  async function estimateCapacity(step) {
    const found = [];
    for (let back = 0; back < 7 && found.length < 3; back++) {  // не больше семи запросов, один раз при входе
      const d = new Date(); d.setDate(d.getDate() - back);
      try {
        const r = await api("/api/analyze/chart/dayMultiLine", { serialNum: acc.serial, dateText: ymd(d) });
        if (r.success !== false && Array.isArray(r.data)) found.push(...capacityFromDay(r.data.filter((x) => x && typeof x.time === "string")));
      } catch (e) { if (e instanceof AuthError) throw e; break; }
    }
    if (!found.length) return null;
    found.sort((a, b) => a - b);
    return Math.round(found[Math.floor(found.length / 2)] * 10) / 10;   // медиана, до десятых
  }
  async function bindInverter(row, step) {
    acc.serial = row.serialNum;
    acc.model = row.deviceTypeText || "";
    acc.plant = row.plantName || "";
    acc.lithium = row.batteryType !== "LEAD_ACID";
    const kw = parseFloat(row.powerRatingText);
    acc.ratedW = kw > 0 && kw < 200 ? Math.round(kw * 1000) : 5000;
    acc.soh = parseInt(row.sohText, 10) || null;
    // ёмкость батареи по сообщению инвертора (А·ч × число батарей × номинальное напряжение). Владелец подтверждает её на следующем шаге.
    const ah = (parseFloat(row.batCapacity) || 0) * (parseInt(row.batParallelNum, 10) || 1);
    acc.guessKwh = ah > 0 ? Math.round(ah * (acc.lithium ? 51.2 : 48) / 10) / 100 : null;
    step(t("login.step.settings"));
    try {                                                     // нижний порог разряда — из настроек самого инвертора
      const hold = await api("/web/maintain/remoteRead/read", { inverterSn: acc.serial, startRegister: 0, pointNumber: 127 });
      const cut = parseInt(hold.HOLD_SOC_LOW_LIMIT_EPS_DISCHG || hold.HOLD_DISCHG_CUT_OFF_SOC_EOD, 10);
      if (hold.success && cut >= 0 && cut <= 90) S.cutoff = cut;
    } catch (e) { /* не критично: останется значение по умолчанию */ }
    S.overloadW = Math.round(acc.ratedW * 0.85 / 100) * 100;
    acc.estKwh = null;
    if (S.capSerial !== acc.serial) { step(t("login.step.capacity")); try { acc.estKwh = await estimateCapacity(step); } catch (e) { /* останется значение от инвертора */ } }
    await fetchSupport();                                     // контакты поддержки — не критично, при ошибке раздел покажет «нет данных»
    N.saveAccount(JSON.stringify(acc)); saveSettings();
  }

  // ---------------------------------------------------------------- техническая поддержка
  // Контакты установщика и дилера отдаёт вход мобильного API производителя (/api/login) в блоке techInfo:
  // techInfoType1/techInfo1 — родительская учётная запись владельца (установщик), techInfoType2/techInfo2 — следующая выше (дилер).
  // Тот же вход, что в официальном приложении; сессию веб-входа он не сбрасывает. Обновляется при входе и не чаще раза в сутки.
  const SUPPORT_MS = 86400000;
  function parseSupport(body) {
    const ti = body && body.techInfo && typeof body.techInfo === "object" ? body.techInfo : {}, out = [];
    const n = Math.min(4, Math.max(2, parseInt(ti.techInfoCount, 10) || 0));
    for (let i = 1; i <= n; i++) {
      const value = String(ti["techInfo" + i] == null ? "" : ti["techInfo" + i]).trim().slice(0, 80);
      const type = String(ti["techInfoType" + i] || "").toUpperCase().replace(/[^A-Z0-9_]/g, "").slice(0, 30);
      if (!value) continue;
      const role = i === 1 ? "installer" : i === 2 ? "dealer" : "other", same = out.find((c) => c.type === type && c.value === value);
      if (same) { if (same.role === "installer" && role === "dealer") same.role = "both"; continue; }
      out.push({ role, type, value });
    }
    return out;
  }
  let supportBusy = false;
  async function fetchSupport() {
    if (!acc || supportBusy) return false;
    supportBusy = true;
    try {
      const r = await call(acc.server, "/api/login", { account: acc.user, password: acc.pass });
      const body = r && r.ok ? readJson(r.body, null) : null;
      if (!body || body.success !== true) return false;      // неверный пароль, сбой сети — оставляем прежние контакты
      acc.support = { at: Date.now(), list: parseSupport(body) };
      return true;
    } catch (e) { return false; } finally { supportBusy = false; }
  }
  async function refreshSupportIfStale() {
    if (!acc || !acc.serial || (acc.support && Date.now() - acc.support.at < SUPPORT_MS)) return;
    if (await fetchSupport()) { if (!DEMO) N.saveAccount(JSON.stringify(acc)); renderSettings(); }
  }
  // кнопки для одного контакта: мессенджер, звонок, почта, копирование
  function supportActions(c) {
    const v = c.value, digits = v.replace(/[^\d]/g, ""), phone = /^\+?[\d\s\-().]{7,20}$/.test(v) && digits.length >= 7;
    const intl = (v.trim().startsWith("+") ? "+" : "") + digits, T = c.type, out = [];
    const email = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
    if (/WHATSAPP/.test(T) && phone) out.push({ label: "WhatsApp", url: "https://wa.me/" + digits, main: true });
    if (/TELEGRAM/.test(T)) { if (phone) out.push({ label: "Telegram", url: "https://t.me/+" + digits, main: true }); else if (/^@?[A-Za-z0-9_]{4,32}$/.test(v)) out.push({ label: "Telegram", url: "https://t.me/" + v.replace(/^@/, ""), main: true }); }
    if (/VIBER/.test(T) && phone) out.push({ label: "Viber", url: "viber://chat?number=" + encodeURIComponent(intl), main: true });
    if (email) out.push({ label: t("support.write"), url: "mailto:" + v, main: !out.length });
    if (phone) out.push({ label: t("support.call"), url: "tel:" + intl, main: !out.length });
    out.push({ label: t("support.copy"), copy: v });
    return out;
  }
  function supportTypeLabel(c) {
    const T = c.type, map = [["WHATSAPP", "WhatsApp"], ["TELEGRAM", "Telegram"], ["VIBER", "Viber"], ["WECHAT", "WeChat"], ["LINE", "LINE"], ["FACEBOOK", "Facebook"], ["SKYPE", "Skype"], ["EMAIL", t("support.email")], ["MAIL", t("support.email")], ["PHONE", t("support.phone")], ["TEL", t("support.phone")], ["MOBILE", t("support.phone")]];
    const hit = map.find(([k]) => T.includes(k));
    return hit ? hit[1] : T ? T.replace(/_ID$/, "").replace(/_/g, " ").toLowerCase().replace(/^./, (x) => x.toUpperCase()) : "";
  }
  function supportHtml() {
    const list = acc && acc.support && Array.isArray(acc.support.list) ? acc.support.list : [];
    const items = list.map((c, i) => `<div class="cl-acc cl-sup"><span class="k">${t("support." + c.role)}${supportTypeLabel(c) ? " · " + esc(supportTypeLabel(c)) : ""}</span>
        <span class="v">${esc(c.value)}</span>
        <div class="cl-sup-b">${supportActions(c).map((a, j) => `<button class="${a.main ? "main" : ""}" data-sup="${i}:${j}">${esc(a.label)}</button>`).join("")}</div></div>`).join("");
    const when = acc && acc.support ? new Date(acc.support.at).toLocaleDateString(I18N.locale, { day: "numeric", month: "long" }) : "";
    return (items || `<div class="cl-acc">${t("support.none")}</div>`) +
      `<em class="cl-note" style="display:block;text-align:left;margin-top:.5rem">${t("support.hint")}${when ? " " + t("support.updated", { d: when }) + "." : ""}</em>
      ${DEMO ? "" : `<button class="cl-btn ghost" id="clSupRefresh">${t("support.refresh")}</button>`}`;
  }
  function bindSupport(pg) {
    const list = acc && acc.support && Array.isArray(acc.support.list) ? acc.support.list : [];
    pg.querySelectorAll("[data-sup]").forEach((b) => {
      const [i, j] = b.dataset.sup.split(":").map(Number), a = list[i] && supportActions(list[i])[j];
      if (!a) return;
      b.onclick = () => {
        if (a.url) return N.open(a.url);
        const done = () => { b.textContent = t("support.copied"); setTimeout(() => { if (b.isConnected) b.textContent = a.label; }, 1500); };
        try { navigator.clipboard.writeText(a.copy).then(done, () => { legacyCopy(a.copy); done(); }); } catch (e) { legacyCopy(a.copy); done(); }
      };
    });
    const rb = pg.querySelector("#clSupRefresh");
    if (rb) rb.onclick = async () => {
      rb.disabled = true; rb.textContent = t("support.busy");
      const ok = await fetchSupport();
      if (ok) { if (!DEMO) N.saveAccount(JSON.stringify(acc)); renderSettings(); return; }
      if (rb.isConnected) { rb.disabled = false; rb.textContent = t("support.err"); setTimeout(() => { if (rb.isConnected) rb.textContent = t("support.refresh"); }, 2500); }
    };
  }
  function legacyCopy(text) {
    const ta = document.createElement("textarea"); ta.value = text; ta.setAttribute("readonly", ""); ta.style.cssText = "position:fixed;opacity:0";
    document.body.appendChild(ta); ta.select(); try { document.execCommand("copy"); } catch (e) { /* без копирования */ } ta.remove();
  }

  // ---------------------------------------------------------------- показания
  const cache = { data: null, rt: null, energy: {}, day: [], month: [], prev: [], row: null, slowAt: 0, okAt: 0, samples: [], hist: [] };
  const pad = (n) => String(n).padStart(2, "0");
  const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const dayKey = (date) => "day:" + (acc ? acc.serial : "") + ":" + date;
  const num = (v) => (Number.isFinite(+v) ? +v : 0);

  // Показания правдоподобны? Мусор (сбой связи, чужое устройство) на экран не попадает.
  function plausible(rt) {
    return rt && Number.isFinite(+rt.soc) && rt.soc >= 0 && rt.soc <= 100 && num(rt.vBat) >= 0 && num(rt.vBat) < 800
      && num(rt.vacr) < 3200 && num(rt.consumptionPower) < 200000 && num(rt.pToUser) < 200000;
  }

  // --- опрос сервера производителя
  const cloud = { backoff: CLOUD_MS, at: 0 };
  let lastTouch = Date.now();
  document.addEventListener("pointerdown", () => { lastTouch = Date.now(); }, { passive: true, capture: true });
  async function cloudTick(force) {
    // экран просто висит без касаний больше пяти минут — опрашиваем облако вчетверо реже, чтобы не нагружать сервер производителя
    const gap = Date.now() - lastTouch > 300000 ? Math.max(cloud.backoff, CLOUD_MS * 4) : cloud.backoff;
    if (!force && Date.now() - cloud.at < gap - 500) return;
    cloud.at = Date.now();
    // Первый показ после запуска — сразу последние известные показания, без ожидания; свежий замер запросим через несколько секунд.
    const first = !cache.rt || DEMO;
    if (first) cloud.at = Date.now() - cloud.backoff + 6000;
    // Просим инвертор прислать свежий замер. Портал ограничивает частоту: на отказ отвечаем увеличением паузы.
    if (!first) try {
      const r = await api("/web/maintain/remoteTransfer/refreshInputData", { inverterSn: acc.serial });
      if (r.success) { cloud.backoff = CLOUD_MS; await new Promise((res) => setTimeout(res, 3500)); }
      else cloud.backoff = Math.min(SLOW_MS, cloud.backoff * 2);
    } catch (e) { if (e instanceof AuthError) throw e; cloud.backoff = Math.min(SLOW_MS, cloud.backoff * 2); }
    const rt = await api("/api/inverter/getInverterRuntime", { serialNum: acc.serial });
    if (rt.success === false) throw new ApiError(rt.msg || "runtime");
    if (!plausible(rt)) throw new ApiError("implausible");
    cache.rt = rt; cache.okAt = Date.now() / 1000;
  }
  async function slowTick() {
    cache.slowAt = Date.now();
    const d = new Date(), pm = new Date(d.getFullYear(), d.getMonth() - 1, 1);
    const safe = async (fn, fallback) => { try { const r = await fn(); return r && r.success !== false ? r : fallback; } catch (e) { if (e instanceof AuthError) throw e; return fallback; } };
    cache.energy = await safe(() => api("/api/inverter/getInverterEnergyInfo", { serialNum: acc.serial }), cache.energy);
    const day = await safe(() => api("/api/analyze/chart/dayMultiLine", { serialNum: acc.serial, dateText: ymd(d) }), null);
    if (day && Array.isArray(day.data)) cache.day = day.data.filter((x) => x && typeof x.time === "string");
    const month = await safe(() => api("/api/inverterChart/monthColumn", { serialNum: acc.serial, year: d.getFullYear(), month: d.getMonth() + 1 }), null);
    if (month && Array.isArray(month.data)) cache.month = month.data;
    if (!cache.prev.length) cache.prev = (await safe(() => api("/api/inverterChart/monthColumn", { serialNum: acc.serial, year: pm.getFullYear(), month: pm.getMonth() + 1 }), { data: [] })).data || [];
    cache.row = ((await safe(() => api(`/web/analyze/data/${ymd(d)}?serialNum=${acc.serial}`, { page: 1, rows: 1 }), { rows: [] })).rows || [])[0] || cache.row;
  }

  function outagesFromDay(pts) {
    // отключение — подряд идущие замеры, где из сети ноль, а дом потребляет
    const out = [], ts = (p) => new Date(p.time.replace(" ", "T")).getTime() / 1000, offAt = (p) => p.gridPower === 0 && p.consumption > 0;
    for (let i = 0; i < pts.length; i++) {
      if (!offAt(pts[i])) continue;
      let j = i;
      while (j + 1 < pts.length && offAt(pts[j + 1])) j++;
      const start = ts(pts[i]), end = j + 1 < pts.length ? ts(pts[j + 1]) : ts(pts[j]) + 300;
      if (Number.isFinite(start) && Number.isFinite(end)) out.push({ start, end, soc_start: pts[i].soc, soc_end: pts[j].soc, open: j + 1 >= pts.length });
      i = j;
    }
    return out;
  }
  function pastOutages() {
    const all = [];
    for (let i = 1; i <= 30; i++) {
      const d = new Date(); d.setDate(d.getDate() - i);
      const saved = readJson(localStorage.getItem(dayKey(ymd(d))), null);
      if (Array.isArray(saved)) all.push(...saved.filter((o) => o && Number.isFinite(o.start) && Number.isFinite(o.end)));
    }
    return all;
  }
  let backfillDay = 1;
  async function backfill() {                                 // по одному прошедшему дню за раз — журнал отключений за 30 дней
    if (!acc || !acc.serial || document.hidden) return;
    for (; backfillDay <= 30; backfillDay++) {
      const d = new Date(); d.setDate(d.getDate() - backfillDay);
      if (localStorage.getItem(dayKey(ymd(d))) !== null) continue;
      try {
        const r = await api("/api/analyze/chart/dayMultiLine", { serialNum: acc.serial, dateText: ymd(d) });
        if (r.success !== false) localStorage.setItem(dayKey(ymd(d)), JSON.stringify(outagesFromDay((r.data || []).filter((x) => x && typeof x.time === "string")).map(({ open, ...o }) => o)));
      } catch (e) { /* попробуем в следующий раз */ }
      backfillDay++;
      return;
    }
  }

  const heating = (when) => when.getMonth() + 1 >= 10 || when.getMonth() + 1 <= 4;
  function monthCost(kwh, when) {
    if (S.tariffMode === "electro" && heating(when)) return Math.min(kwh, S.electroLimit) * S.priceElectro + Math.max(0, kwh - S.electroLimit) * S.priceBase;
    return kwh * S.priceBase;
  }
  function costInfo(monthKwh, todayKwh, when) {
    const electro = S.tariffMode === "electro" && heating(when), month = monthCost(monthKwh, when), r2 = (v) => Math.round(v * 100) / 100;
    return { today: r2(month - monthCost(Math.max(0, monthKwh - todayKwh), when)), month: r2(month),
      rate: electro && monthKwh < S.electroLimit ? S.priceElectro : S.priceBase, month_kwh: Math.round(monthKwh * 10) / 10, today_kwh: Math.round(todayKwh * 10) / 10,
      mode: S.tariffMode, base_rate: S.priceBase, limit: electro ? S.electroLimit : null };
  }

  function build() {
    const rt = cache.rt, e = cache.energy || {}, now = Date.now() / 1000;
    if (!rt || !acc) return;
    const gridV = num(rt.vacr) / 10, offGrid = !!(num(rt.status) & 0xC0);
    const charge = num(rt.pCharge), discharge = num(rt.pDisCharge);
    const n = {
      grid_ok: gridV >= 150 && !offGrid, grid_v: gridV, grid_hz: num(rt.fac) / 100, grid_w: num(rt.pToUser), export_w: num(rt.pToGrid),
      load_w: num(rt.consumptionPower) || num(rt.epsLoadPower) || num(rt.peps), pv_w: num(rt.ppv), soc: num(rt.soc), bat_v: num(rt.vBat) / 10,
      bat: charge >= 100 ? "charge" : discharge >= 100 ? "discharge" : "idle", charge_w: charge, discharge_w: discharge,
      temp: Math.max(num(rt.tradiator1), num(rt.tradiator2), num(rt.tinner)), status: num(rt.status), fault: num(rt.faultCode), warning: num(rt.warningCode),
      lost: !!rt.lost, device_time: rt.deviceTime ? String(rt.deviceTime).replace(" ", "T") : null,
    };
    const wh = S.batteryKwh * 1000;
    // прогноз по средней мощности за последние минуты, чтобы не прыгал от одного включённого прибора
    cache.samples.push([now, n.load_w, n.discharge_w]); cache.samples = cache.samples.filter((x) => now - x[0] < 600);
    const avg = (i, min) => { const v = cache.samples.map((x) => x[i]).filter((x) => x >= min); return v.length >= 2 ? v.reduce((a, b) => a + b, 0) / v.length : null; };
    const power = Math.round(n.discharge_w >= 100 ? (avg(2, 50) || n.discharge_w) : (avg(1, 0) || n.load_w));
    const usable = Math.max(0, (n.soc - S.cutoff) / 100 * wh);
    // свинцовая батарея без данных о заряде: прогноз не выдумываем
    const socKnown = acc.lithium !== false || n.soc > 0;
    const autonomy = { power, seconds: socKnown && power > 0 && wh > 0 ? usable / power * 3600 : null };
    const kwh = (k) => Math.round(num(e[k])) / 10;
    // солнечные панели: сколько входов у инвертора, что на каждом сейчас, и есть ли признаки того, что панели вообще подключены
    const inputs = Math.min(3, Math.max(1, num(rt.pvStringNumber) || 3));
    const strings = [1, 2, 3].slice(0, inputs).map((i) => ({ w: num(rt["ppv" + i]), v: Math.round(num(rt["vpv" + i])) / 10 })).filter((x) => x.v >= 30 || x.w > 0);
    if (!S.pvSeen && (n.pv_w > 0 || strings.length || num(e.totalYielding) > 0)) { S.pvSeen = true; N.setSettings(JSON.stringify(S)); }
    const pvShow = S.solar === "on" || (S.solar === "auto" && S.pvSeen);
    const selfUsed = Math.max(0, kwh("todayYielding") - kwh("todayExport"));   // сколько солнечной энергии сегодня осталось в доме

    const todayOut = outagesFromDay(cache.day);
    const lastOpen = todayOut.length && todayOut[todayOut.length - 1].open ? todayOut[todayOut.length - 1] : null;
    if (n.grid_ok) cache.offSince = null;
    const openOut = !n.grid_ok && !n.lost ? (lastOpen || { start: cache.offSince || (cache.offSince = now), soc_start: n.soc }) : null;
    const closed = [...pastOutages(), ...todayOut.filter((o) => o !== (openOut && lastOpen))].map(({ open, ...o }) => o).sort((a, b) => a.start - b.start);
    const midnight = new Date(); midnight.setHours(0, 0, 0, 0);
    const stats = (since) => { let c = 0, s = 0; for (const o of [...closed, ...(openOut ? [{ start: openOut.start, end: now }] : [])]) { const ov = Math.min(o.end, now) - Math.max(o.start, since); if (ov > 0) { c++; s += ov; } } return [c, s]; };

    const today = new Date().getDate(), monthRows = cache.month.filter((r) => r && r.day <= today);
    const monthKwh = monthRows.reduce((a, r) => a + (r.day === today ? 0 : num(r.eToUserDay)), 0) / 10 + kwh("todayImport");
    const alarms = [];
    if (n.load_w >= S.overloadW) alarms.push("overload");
    if (n.grid_ok && n.grid_v < 190) alarms.push("grid_low");
    if (n.grid_v > 253) alarms.push("grid_high");
    if (n.temp >= 75) alarms.push("temp");
    const row = cache.row;
    const battery = row ? { soh: acc.soh || 100, temp: parseFloat(row.bmsMaxCellTemp) || 0, cycles: parseInt(row.bmsCycleCnt, 10) || 0 } : null;
    if (battery) battery.cycles_est = wh ? Math.round(kwh("totalDischarging") * 1000 / wh * 10) / 10 : null;

    cache.data = {
      updated: cache.okAt, serial: acc.serial, source: "cloud", demo: DEMO, stale: n.lost || rt.hasRuntimeData === false, now: n,
      forecast: "", autonomy, time_to_full: n.bat === "charge" && charge > 0 && n.soc < 100 ? (100 - n.soc) / 100 * wh / charge * 3600 : null,
      today: { import: kwh("todayImport"), usage: kwh("todayUsage"), charge: kwh("todayCharging"), discharge: kwh("todayDischarging"), pv: kwh("todayYielding"), export: kwh("todayExport") },
      total: { import: kwh("totalImport"), usage: kwh("totalUsage"), charge: kwh("totalCharging"), discharge: kwh("totalDischarging"), pv: kwh("totalYielding"), export: kwh("totalExport") },
      pv: { show: pvShow, now_w: n.pv_w, strings, export_w: n.export_w, exports: kwh("totalExport") > 0 || n.export_w > 0, saved_today: S.showCost ? Math.round(selfUsed * S.priceBase) : null },
      outages: { current_start: openOut ? openOut.start : null, current_soc_start: openOut ? openOut.soc_start : null, today: stats(midnight.getTime() / 1000),
        week: stats(now - 7 * 86400), month: stats(now - 30 * 86400), list: closed.slice(-20), journal_since: closed.length ? closed[0].start : null },
      alarms, battery, cost: S.showCost ? costInfo(monthKwh, kwh("todayImport"), new Date()) : null, schedule: null, pending_notifications: 0, push_devices: 0,
      day: cache.day.map((x) => [x.time.slice(11, 16), -num(x.gridPower), num(x.consumption), num(x.batteryDischarging), num(x.soc), num(x.solarPv)]),
      config: { battery_wh: wh, cutoff_soc: S.cutoff, overload_w: S.overloadW, rated_w: acc.ratedW || 5000, grid_low_v: 190, grid_high_v: 253, temp_max: 75, soc_alerts: [50, 30, 20], summary_time: "", poll_seconds: 30 },
    };
    // итоги по дням для экрана «Стоимость»: прошлый месяц и текущий
    const d = new Date(), rows = [], pm = new Date(d.getFullYear(), d.getMonth() - 1, 1);
    for (const r of cache.prev) if (r) rows.push({ date: `${pm.getFullYear()}-${pad(pm.getMonth() + 1)}-${pad(r.day)}`, import: num(r.eToUserDay) / 10, usage: num(r.eConsumptionDay) / 10 });
    for (const r of monthRows) rows.push({ date: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(r.day)}`, import: r.day === today ? kwh("todayImport") : num(r.eToUserDay) / 10, usage: num(r.eConsumptionDay) / 10 });
    cache.hist = rows.filter((r) => r.import || r.usage);
  }

  // Раз за запуск сверяем сохранённые сведения об инверторе с учётной записью: модель, мощность, тип батареи.
  let synced = false;
  async function syncAccount() {
    if (synced) return;
    synced = true;
    try {
      const inv = await api("/web/config/inverter/list", { page: 1, rows: 50 });
      const row = (inv.rows || []).find((r) => r && r.serialNum === acc.serial);
      if (!row) return;
      const kw = parseFloat(row.powerRatingText), lithium = row.batteryType !== "LEAD_ACID";
      if (lithium !== acc.lithium || (row.deviceTypeText || "") !== acc.model) {
        acc.lithium = lithium; acc.model = row.deviceTypeText || acc.model;
        if (kw > 0 && kw < 200) acc.ratedW = Math.round(kw * 1000);
        if (!DEMO) N.saveAccount(JSON.stringify(acc));
        renderSettings();
      }
    } catch (e) { synced = false; }
  }
  let busy = false, authLost = false;
  async function tick(force) {
    if (!acc || !acc.serial || busy || authLost || (document.hidden && !force)) return;
    busy = true;
    try {
      await syncAccount();
      await cloudTick(force);
      if (Date.now() - cache.slowAt > SLOW_MS || force) await slowTick();
      build();
    } catch (e) {
      if (e instanceof AuthError && e.message === "password") { authLost = true; showLogin(t("login.err.expired")); }
    } finally { busy = false; }
  }

  window.CloudProvider = { get: async () => cache.data, hist: () => cache.hist || [], refresh: () => tick(true) };

  // ---------------------------------------------------------------- интерфейс
  const css = document.createElement("style");
  css.textContent = `
  .cl-over { position: fixed; inset: 0; z-index: 20; display: grid; place-items: center; padding: calc(var(--sat) + 1rem) 5vw calc(var(--sab) + 1rem); background: rgba(5, 7, 14, .78); overflow-y: auto; touch-action: pan-y; }
  .cl-card { width: min(100%, 27rem); padding: 1.7rem 1.5rem 1.4rem; border-radius: 1.8rem; background: #11141f; border: 1px solid var(--glass-line); box-shadow: 0 2rem 5rem rgba(0, 0, 0, .6); }
  .cl-card h1 { margin: 0 0 .3rem; font-size: 1.6rem; } .cl-card p { margin: 0 0 1.1rem; color: var(--ink-2); font-size: .95rem; line-height: 1.42; }
  .cl-card ul { margin: 0 0 1.1rem; padding-left: 1.15rem; color: var(--ink-2); font-size: .92rem; line-height: 1.42; } .cl-card li { margin-bottom: .45rem; }
  .cl-f { display: block; margin-bottom: .9rem; } .cl-f > span { display: block; margin-bottom: .35rem; color: var(--ink-2); font-size: .8rem; }
  .cl-f input, .cl-f select { width: 100%; padding: .85rem .95rem; border-radius: .9rem; border: 1px solid var(--glass-line); background: rgba(255, 255, 255, .06); color: var(--ink); font: inherit; font-size: 1.05rem; outline: none; -webkit-user-select: text; user-select: text; }
  .cl-f input:focus, .cl-f select:focus { border-color: var(--grid); } .cl-f.bad input { border-color: var(--crit); }
  .cl-f select option { background: #11141f; }
  .cl-f small { display: block; margin: .3rem 0 0; padding: 0; color: var(--crit); font-size: .78rem; min-height: 1em; font-weight: 400; }
  .cl-f em { display: block; margin-top: .3rem; font-style: normal; color: var(--ink-3); font-size: .78rem; line-height: 1.35; }
  .cl-pass { position: relative; } .cl-pass button { position: absolute; right: .4rem; top: 50%; transform: translateY(-50%); border: 0; background: none; color: var(--ink-3); font: inherit; font-size: .8rem; padding: .5rem; }
  .cl-msg { margin: 0 0 .9rem; padding: .7rem .9rem; border-radius: .9rem; font-size: .9rem; line-height: 1.35; background: rgba(239, 77, 77, .14); border: 1px solid rgba(239, 77, 77, .5); }
  .cl-msg.info { background: rgba(75, 151, 240, .12); border-color: rgba(75, 151, 240, .45); }
  .cl-msg.warn { background: rgba(250, 178, 25, .1); border-color: rgba(250, 178, 25, .45); }
  .cl-btn { width: 100%; appearance: none; border: 0; border-radius: 1rem; padding: 1rem; background: var(--grid); color: #fff; font: inherit; font-size: 1.05rem; font-weight: 650; }
  .cl-btn[disabled] { opacity: .5; } .cl-btn.ghost { background: rgba(255, 255, 255, .07); border: 1px solid var(--glass-line); margin-top: .6rem; font-weight: 500; }
  .cl-note { margin-top: 1rem; color: var(--ink-3); font-size: .76rem; line-height: 1.4; text-align: center; }
  .cl-check { display: flex; gap: .7rem; align-items: flex-start; margin: 0 0 1.1rem; font-size: .92rem; line-height: 1.35; }
  .cl-check input { flex: none; width: 1.35rem; height: 1.35rem; margin: .05rem 0 0; accent-color: var(--grid); }
  .cl-langs { display: flex; gap: .4rem; margin-bottom: 1.1rem; }
  .cl-langs button { flex: 1; appearance: none; padding: .5rem .2rem; border-radius: .8rem; border: 1px solid var(--glass-line); background: rgba(255, 255, 255, .05); color: var(--ink-2); font: inherit; font-size: .85rem; }
  .cl-langs button.on { background: rgba(75, 151, 240, .2); border-color: var(--grid); color: var(--ink); }
  .cl-inv { display: block; width: 100%; text-align: left; margin-bottom: .6rem; padding: .85rem 1rem; border-radius: 1rem; border: 1px solid var(--glass-line); background: rgba(255, 255, 255, .06); color: var(--ink); font: inherit; }
  .cl-inv b { display: block; } .cl-inv span { color: var(--ink-3); font-size: .82rem; }
  .cl-gear { position: fixed; z-index: 5; right: 3.5vw; top: calc(var(--sat) + 1.4vh); width: 2.6rem; height: 2.6rem; border-radius: 50%; border: 1px solid var(--glass-line); background: rgba(0, 0, 0, .55); color: var(--ink); display: grid; place-items: center; padding: 0; overflow: visible; }
  .cl-gear svg { width: 1.35rem; height: 1.35rem; fill: none; stroke: currentColor; stroke-width: 1.6; stroke-linecap: round; stroke-linejoin: round; }
  @media (orientation: landscape) { .cl-gear { right: auto; left: max(2.4vw, var(--sal)); top: auto; bottom: calc(3.4vh + 4.9rem); } }   /* над часами при любой высоте экрана */
  /* при отключении сети панель скрыта: шестерёнка возвращает её поверх аварийного экрана и убирает обратно */
  body.blackout .cl-gear { opacity: .7; top: auto; left: auto; right: 3.5vw; bottom: calc(var(--sab) + 13.5vh); }
  @media (orientation: landscape) { body.blackout .cl-gear { right: auto; left: 46vw; bottom: auto; top: calc(var(--sat) + 3vh); } }   /* между надписью об отключении и часами */
  body.blackout.peek .deck { transform: none; opacity: 1; pointer-events: auto; } body.blackout.peek .hud { opacity: 0; pointer-events: none; }
  body.blackout.peek .cl-gear { opacity: 1; background: var(--grid); border-color: var(--grid); }
  /* пометка «демо-данные» держится рядом с шестерёнкой на всех экранах */
  .cl-demo-tag { position: absolute; right: 0; top: calc(100% + .3rem); padding: .16rem .5rem; border-radius: .5rem; background: var(--warn); color: #1a1200; font-size: .62rem; font-weight: 700; letter-spacing: .06em; text-transform: uppercase; white-space: nowrap; pointer-events: none; }
  @media (orientation: landscape) { .cl-demo-tag { right: auto; left: calc(100% + .4rem); top: 50%; transform: translateY(-50%); } }
  @media (orientation: portrait) { body.blackout .cl-demo-tag { top: 50%; right: calc(100% + .4rem); transform: translateY(-50%); } }
  .cl-set { overflow-y: auto; touch-action: pan-x pan-y; overscroll-behavior-y: contain; display: block !important; padding-bottom: 5rem !important; }
  .cl-set h3 { margin: 1.3rem 0 .6rem; font-size: .8rem; font-weight: 600; letter-spacing: .08em; text-transform: uppercase; color: var(--ink-3); }
  .cl-set .cl-f { margin-bottom: .7rem; } .cl-row { display: grid; grid-template-columns: 1fr 1fr; gap: .7rem; align-items: end; }
  .cl-sw { display: flex; justify-content: space-between; align-items: center; gap: 1rem; padding: .55rem 0; font-size: .95rem; }
  .cl-sw input { width: 2.9rem; height: 1.7rem; appearance: none; border-radius: 1rem; background: rgba(255, 255, 255, .16); position: relative; transition: background .3s; flex: none; }
  .cl-sw input::after { content: ""; position: absolute; left: .18rem; top: .18rem; width: 1.34rem; height: 1.34rem; border-radius: 50%; background: #fff; transition: transform .3s cubic-bezier(.32, 1.28, .45, 1); }
  .cl-sw input:checked { background: var(--good); } .cl-sw input:checked::after { transform: translateX(1.2rem); }
  .cl-acc { padding: .8rem 1rem; border-radius: 1rem; background: rgba(255, 255, 255, .06); border: 1px solid var(--glass-line); font-size: .9rem; line-height: 1.5; color: var(--ink-2); }
  .cl-acc b { display: block; font-size: 1rem; color: var(--ink); } .cl-acc a { color: var(--grid); text-decoration: none; }
  .cl-saved { color: var(--good); font-size: .8rem; min-height: 1.1em; margin-top: .3rem; text-align: center; }
  .cl-link { appearance: none; border: 0; background: none; padding: .2rem 0; color: var(--grid); font: inherit; font-size: .9rem; text-align: left; }
  .cl-sup { margin-bottom: .6rem; } .cl-sup .v { display: block; color: var(--ink); font-size: 1.02rem; word-break: break-all; margin: .1rem 0 .55rem; }
  .cl-sup .k { font-size: .78rem; color: var(--ink-3); }
  .cl-sup-b { display: flex; flex-wrap: wrap; gap: .45rem; }
  .cl-sup-b button { appearance: none; border: 1px solid var(--glass-line); background: rgba(255, 255, 255, .08); color: var(--ink); border-radius: .8rem; padding: .5rem .85rem; font: inherit; font-size: .88rem; font-weight: 600; }
  .cl-sup-b button.main { background: var(--good); border-color: transparent; color: #04130d; }`;
  document.head.appendChild(css);
  const over = document.createElement("div");
  over.className = "cl-over"; over.hidden = true;
  document.body.appendChild(over);
  const esc = (s) => String(s === null || s === undefined ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const dec = (v) => String(v).replace(".", I18N.lang === "en" ? "." : ",");
  const parseNum = (text) => { const s = String(text).trim().replace(",", "."); return /^\d+(\.\d+)?$/.test(s) ? parseFloat(s) : NaN; };
  const langButtons = () => `<div class="cl-langs">${I18N.langs.map(([v, name]) => `<button type="button" data-lang="${v}" class="${v === I18N.lang ? "on" : ""}">${name}</button>`).join("")}</div>`;
  const bindLangs = (root) => root.querySelectorAll("[data-lang]").forEach((b) => { b.onclick = () => { if (b.dataset.lang !== S.lang) { S.lang = b.dataset.lang; saveSettings(); location.reload(); } }; });

  // --- условия использования: показываются один раз, до входа
  function showTerms(readOnly) {
    over.hidden = false;
    over.innerHTML = `<form class="cl-card" novalidate>
      ${readOnly ? "" : langButtons()}
      <h1>${t("terms.title")}</h1>
      <ul><li>${t("terms.unofficial")}</li><li>${t("terms.responsibility")}</li><li>${t("terms.settings")}</li><li>${t("terms.data")}</li></ul>
      ${readOnly ? "" : `<label class="cl-check"><input type="checkbox" id="clAgree"><span>${t("terms.agree")}</span></label>`}
      <button class="cl-btn" id="clTermsGo" ${readOnly ? "" : "disabled"}>${t(readOnly ? "common.close" : "terms.continue")}</button></form>`;
    bindLangs(over);
    if (!readOnly) $("#clAgree").onchange = () => { $("#clTermsGo").disabled = !$("#clAgree").checked; };
    over.querySelector("form").onsubmit = (ev) => {
      ev.preventDefault();
      if (readOnly) { over.hidden = true; over.innerHTML = ""; return; }
      if (!$("#clAgree").checked) return;
      S.accepted = true; saveSettings(); showLogin();
    };
  }

  // --- регистрация новой учётной записи: открытая форма портала производителя (та же, что кнопка Register на его сайте)
  const REG_SERVER = "eu";
  const REGIONS = [2, 1, 3, 4, 5];                              // Европа, Китай, Ближний Восток и Африка, Америка, Азия и Океания
  const ZONES = ["WEST12", "WEST11", "WEST10", "WEST9", "WEST8", "WEST7", "WEST6", "WEST5", "WEST4", "WEST3", "WEST2", "WEST1", "ZERO", "EAST1", "EAST2", "EAST3", "EAST3_30",
    "EAST4", "EAST5", "EAST5_30", "EAST6", "EAST6_30", "EAST7", "EAST8", "EAST9", "EAST10", "EAST11", "EAST12"];
  const zoneLabel = (z) => (z === "ZERO" ? "GMT" : "GMT " + (z.startsWith("WEST") ? "−" : "+") + z.replace(/^(WEST|EAST)/, "").replace("_30", ":30"));
  function deviceZone() {                                       // зимнее (стандартное) смещение часового пояса устройства
    const y = new Date().getFullYear(), off = -Math.max(new Date(y, 0, 1).getTimezoneOffset(), new Date(y, 6, 1).getTimezoneOffset()) / 60;
    const z = off === 0 ? "ZERO" : (off < 0 ? "WEST" : "EAST") + String(Math.abs(off)).replace(".5", "_30");
    return ZONES.includes(z) ? z : "";
  }
  const BAD_CHARS = /[&'"<>,\\]/;
  const emailOk = (v) => /^[a-z0-9!#$%&'*+/=?^_`{|}~-]+(\.[a-z0-9!#$%&'*+/=?^_`{|}~-]+)*@([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z0-9]([a-z0-9-]*[a-z0-9])?$/i.test(v);
  // простой запрос к порталу без входа: ответ — JSON или true/false
  async function open(path, form) {
    const r = await call(REG_SERVER, path, form);
    if (!r.ok || r.status !== 200) throw new NetError(r.error || "status");
    if (r.body === "") return null;                            // на вопросы «существует ли…» портал отвечает true или пустым ответом
    const body = readJson(r.body, undefined);
    if (body === undefined) throw new NetError("bad");
    return body;
  }
  const reg = { step: 1, data: {}, countries: null, busy: false, tries: 0 };
  async function loadCountries() {
    if (reg.countries) return;
    try {
      const list = await open("/locale/allCountry", { t: "1" });
      if (Array.isArray(list) && list.length > 20) reg.countries = list.filter((c) => c && typeof c.value === "string" && typeof c.text === "string");
    } catch (e) { /* останется короткий список */ }
    if (!reg.countries) reg.countries = [["UKRAINE", "Ukraine"], ["POLAND", "Poland"], ["GERMANY", "Germany"], ["MOLDOVA", "Moldova"], ["ROMANIA", "Romania"]].map(([value, text]) => ({ value, text, supportDst: true }));
  }
  function showRegister() {
    const d = reg.data;
    if (d.customerCode === undefined) d.customerCode = DEV.installerCode;
    if (d.support === undefined) d.support = DEV.ownInstaller;
    if (d.name === undefined) d.name = t("reg.station.default");
    over.hidden = false;
    const field = (id, label, attrs, hint) => `<label class="cl-f" id="f_${id}"><span>${label}</span><input id="r_${id}" value="${esc(d[id] || "")}" ${attrs || ""}><small></small>${hint ? `<em>${hint}</em>` : ""}</label>`;
    const steps = `<div class="cl-note" style="margin:0 0 .8rem;text-align:left">${t("reg.step", { i: reg.step, n: 2 })}</div>`;
    if (reg.step === 1) {
      over.innerHTML = `<form class="cl-card" novalidate>
        <h1>${t("reg.title")}</h1>${steps}
        <p>${t("reg.intro")}</p>
        <div class="cl-msg" id="clMsg" hidden></div>
        ${field("account", t("reg.account"), 'autocomplete="username" autocapitalize="none" spellcheck="false" maxlength="30"', t("reg.account.hint"))}
        ${field("email", t("reg.email"), 'type="email" inputmode="email" autocomplete="email" autocapitalize="none" maxlength="100"', t("reg.email.hint"))}
        ${field("password", t("login.pass"), 'type="password" autocomplete="new-password" maxlength="50"', t("reg.password.hint"))}
        ${field("repeat", t("reg.repeat"), 'type="password" autocomplete="new-password" maxlength="50"')}
        <button class="cl-btn" id="clGo">${t("inv.next")}</button>
        <button type="button" class="cl-btn ghost" id="clBack">${t("reg.have")}</button></form>`;
    } else {
      const opt = (v, text, sel) => `<option value="${esc(v)}"${sel ? " selected" : ""}>${esc(text)}</option>`;
      const country = d.country || "UKRAINE", zone = d.timezone || deviceZone();
      over.innerHTML = `<form class="cl-card" novalidate>
        <h1>${t("reg.title")}</h1>${steps}
        <p>${t("reg.intro2")}</p>
        <div class="cl-msg" id="clMsg" hidden></div>
        ${field("datalogSn", t("reg.sn"), 'autocapitalize="characters" spellcheck="false" maxlength="14"', t("reg.sn.hint"))}
        ${field("checkCode", t("reg.pin"), 'autocapitalize="characters" spellcheck="false" maxlength="7"')}
        ${field("customerCode", t("reg.code"), 'autocapitalize="characters" spellcheck="false" maxlength="50"', t("reg.code.hint"))}
        ${field("name", t("reg.station"), 'maxlength="50"')}
        <label class="cl-f"><span>${t("reg.country")}</span><select id="r_country">${reg.countries.map((c) => opt(c.value, c.text, c.value === country)).join("")}</select></label>
        <div class="cl-row">
          <label class="cl-f" id="f_timezone"><span>${t("reg.timezone")}</span><select id="r_timezone">${opt("", "—", !zone)}${ZONES.map((z) => opt(z, zoneLabel(z), z === zone)).join("")}</select><small></small></label>
          <label class="cl-f"><span>${t("reg.region")}</span><select id="r_region">${REGIONS.map((r) => opt(r, t("reg.region." + r), r === (d.region || 2))).join("")}</select></label>
        </div>
        <label class="cl-sw"><span>${t("reg.support")}</span><input type="checkbox" id="r_support" ${d.support ? "checked" : ""}></label>
        <button class="cl-btn" id="clGo" style="margin-top:.6rem">${t("reg.submit")}</button>
        <button type="button" class="cl-btn ghost" id="clBack">${t("common.back")}</button>
        <div class="cl-note">${t("reg.note")}</div></form>`;
    }
    const msg = (text, info) => { const m = $("#clMsg"); if (!m) return; m.hidden = !text; m.textContent = text || ""; m.classList.toggle("info", !!info); if (text) m.scrollIntoView({ block: "nearest" }); };
    const bad = (id, text) => { const f = $("#f_" + id); f.classList.toggle("bad", !!text); f.querySelector("small").textContent = text || ""; return !!text; };
    const val = (id) => $("#r_" + id).value;
    $("#clBack").onclick = () => { if (reg.busy) return; if (reg.step === 2) { keep(); reg.step = 1; showRegister(); } else showLogin(); };
    function keep() {
      over.querySelectorAll("input[id^=r_], select[id^=r_]").forEach((el) => { const k = el.id.slice(2); d[k] = el.type === "checkbox" ? el.checked : el.value; });
      if (d.region) d.region = +d.region;
    }
    over.querySelector("form").onsubmit = async (ev) => {
      ev.preventDefault();
      const btn = $("#clGo");
      if (reg.busy) return;
      msg("");
      if (navigator.onLine === false) return msg(t("login.err.offline"));
      if (reg.step === 1) {
        const account = val("account").trim(), email = val("email").trim(), pass = val("password"), rep = val("repeat");
        let err = bad("account", !account ? t("login.err.user.empty") : account.length < 4 ? t("reg.err.account.short") : BAD_CHARS.test(account) ? t("reg.err.chars") : /\s/.test(account) ? t("login.err.user.space") : "");
        err = bad("email", !email ? t("reg.err.email.empty") : !emailOk(email) ? t("reg.err.email.format") : "") || err;
        err = bad("password", !pass ? t("login.err.pass.empty") : pass.length < 8 || !/[A-Za-z]/.test(pass) || !/\d/.test(pass) ? t("reg.err.password.weak") : BAD_CHARS.test(pass) ? t("reg.err.chars") : "") || err;
        err = bad("repeat", !err && rep !== pass ? t("reg.err.repeat") : "") || err;
        if (err) return;
        reg.busy = true; btn.disabled = true; msg(t("reg.checking") + "…", true);
        try {
          if (await open("/web/register/isAccountExist", { account }) === true) { msg(""); bad("account", t("reg.err.accountExists")); return; }
          await loadCountries();
          keep(); d.account = account; d.email = email; reg.step = 2; showRegister();
        } catch (e) { msg(t("login.err.server")); } finally { reg.busy = false; if (btn.isConnected) btn.disabled = false; }
        return;
      }
      const sn = val("datalogSn").trim().toUpperCase(), pin = val("checkCode").trim().toUpperCase(), code = val("customerCode").trim(), name = val("name").trim(), zone = val("timezone");
      let err = bad("datalogSn", !sn ? t("reg.err.sn.empty") : !/^[A-Z0-9]+$/.test(sn) || (sn.length !== 10 && sn.length !== 14) ? t("reg.err.sn.length") : "");
      err = bad("checkCode", !pin ? t("reg.err.pin.empty") : !/^[A-Z0-9]+$/.test(pin) || (pin.length !== 5 && pin.length !== 7) ? t("reg.err.pin.length") : "") || err;
      err = bad("customerCode", !code ? t("reg.err.code.empty") : BAD_CHARS.test(code) ? t("reg.err.chars") : "") || err;
      err = bad("name", !name ? t("reg.err.station.empty") : name.length < 2 ? t("reg.err.station.short") : BAD_CHARS.test(name) ? t("reg.err.chars") : "") || err;
      err = bad("timezone", !zone ? t("reg.err.timezone") : "") || err;
      if (err) return;
      if (reg.tries >= 5) return msg(t("reg.err.tooFrequent"));
      keep(); d.datalogSn = sn; d.checkCode = pin; d.customerCode = code; d.name = name;
      reg.busy = true; btn.disabled = true; $("#clBack").disabled = true; msg(t("reg.checking") + "…", true);
      try {
        if (await open("/web/register/isCustomerCodeExist", { customerCode: code }) !== true) { msg(""); bad("customerCode", t("reg.err.noCustomerCodeOwner")); return; }
        msg(t("reg.creating") + "…", true);
        reg.tries++;
        const c = reg.countries.find((x) => x.value === d.country);
        const res = await open("/web/register/viewer", {
          targetClusterId: String(d.region || 2), clientType: "WEB", account: d.account, password: d.password, repeatPassword: d.password, realName: d.account, role: "VIEWER",
          email: d.email, language: { uk: "UKRAINIAN", ru: "RUSSIA", en: "ENGLISH" }[S.lang], telNumber: "", name, longitude: "", latitude: "", nominalPower: "",
          daylightSavingTime: String(!!(c && c.supportDst)), country: d.country, timezone: zone, address: "", customerCode: code, datalogSn: sn, checkCode: pin, allowRemoteSupport: String(d.support === true),
        });
        if (!res || res.success !== true) {
          const code2 = String(res && res.msg || ""), key = "reg.err." + code2, text = t(key);
          const fieldOf = { accountExists: "account", datalogSnExists: "datalogSn", datalogNotRegistered: "datalogSn", datalogSnOrPinInvalid: "checkCode", checkCodeNotMatch: "checkCode", customerCodeInvalid: "customerCode", noCustomerCodeOwner: "customerCode", customerCodeOwnerRemoved: "customerCode", platformDismatch: "customerCode" }[code2];
          const shown = text === key ? t("reg.err.unknown", { code: code2 || "?" }) : text;
          msg(shown);
          if (code2 === "accountExists") { reg.step = 1; showRegister(); bad("account", shown); } else if (fieldOf && $("#f_" + fieldOf)) bad(fieldOf, shown);
          return;
        }
        // учётная запись создана — сразу входим под ней
        msg(t("reg.created") + "…", true);
        const user = d.account, pass = d.password;
        reg.data = {}; reg.step = 1; reg.tries = 0;
        try {
          const rows = await signIn(user, pass, "auto", (text) => msg(text + "…", true));
          if (rows.length === 1) await finishBind(rows[0], msg); else chooseInverter(rows);
        } catch (e) { showLogin(t("reg.created.login")); const u = $("#clUser"); if (u) u.value = user; }
      } catch (e) { msg(t("login.err.server")); } finally { reg.busy = false; if (btn.isConnected) { btn.disabled = false; $("#clBack").disabled = false; } }
    };
  }

  // --- демонстрационный режим: запускается с экрана входа одной кнопкой
  function startDemo() {
    if (!window.DemoPortal) return;
    const demoAcc = window.DemoPortal.account();
    S.demo = true; S.batteryKwh = demoAcc.guessKwh; S.capSerial = demoAcc.serial; S.cutoff = 15; S.overloadW = 5100; S.showCost = true; S.solar = "auto"; S.pvSeen = true;
    saveSettings();
    acc = demoAcc;
    // журнал отключений за 30 дней — сразу, из той же встроенной модели
    for (let i = 1; i <= 30; i++) { const d = new Date(); d.setDate(d.getDate() - i); localStorage.setItem(dayKey(ymd(d)), JSON.stringify(outagesFromDay(window.DemoPortal.dayPoints(d)).map(({ open, ...o }) => o))); }
    location.reload();
  }
  function exitDemo() {
    S.demo = false; S.capSerial = ""; S.pvSeen = false; S.batteryKwh = DEFAULTS.batteryKwh; S.cutoff = DEFAULTS.cutoff; S.overloadW = DEFAULTS.overloadW;
    saveSettings();
    for (let i = 0; i <= 31; i++) { const d = new Date(); d.setDate(d.getDate() - i); localStorage.removeItem(dayKey(ymd(d))); }
    location.reload();
  }
  // --- вход
  let fails = 0, lockedUntil = 0;
  function showLogin(message) {
    over.hidden = false;
    over.innerHTML = `<form class="cl-card" novalidate>
      ${langButtons()}
      <h1>${t("login.title")}</h1>
      <p>${t("login.intro")}</p>
      <div class="cl-msg${message ? "" : " info"}" id="clMsg" ${message ? "" : "hidden"}>${esc(message || "")}</div>
      <label class="cl-f" id="fUser"><span>${t("login.user")}</span><input id="clUser" autocomplete="username" autocapitalize="none" spellcheck="false" maxlength="64" value="${esc(acc && acc.user || "")}"><small></small></label>
      <label class="cl-f" id="fPass"><span>${t("login.pass")}</span><div class="cl-pass"><input id="clPass" type="password" autocomplete="current-password" maxlength="64"><button type="button" id="clEye">${t("login.show")}</button></div><small></small></label>
      <label class="cl-f"><span>${t("login.server")}</span><select id="clServer"><option value="auto">${t("login.server.auto")}</option>${SERVERS.map((v) => `<option value="${v}">${t("server." + v)}</option>`).join("")}</select></label>
      <button class="cl-btn" id="clGo">${t("login.submit")}</button>
      ${DEV.registration ? `<button type="button" class="cl-btn ghost" id="clReg">${t("login.register")}</button>` : ""}
      <button type="button" class="cl-btn ghost" id="clDemo">${t("login.demo")}</button>
      <div class="cl-note">${t("login.note")}</div>
    </form>`;
    bindLangs(over);
    const msg = (text, info) => { const m = $("#clMsg"); if (!m) return; m.hidden = !text; m.textContent = text || ""; m.classList.toggle("info", !!info); };
    if (DEV.registration) $("#clReg").onclick = () => { reg.step = 1; showRegister(); };
    $("#clDemo").onclick = startDemo;
    $("#clEye").onclick = () => { const p = $("#clPass"); p.type = p.type === "password" ? "text" : "password"; $("#clEye").textContent = t(p.type === "password" ? "login.show" : "login.hide"); };
    over.querySelector("form").onsubmit = async (ev) => {
      ev.preventDefault();
      const user = $("#clUser").value.trim(), pass = $("#clPass").value, btn = $("#clGo");
      if (btn.disabled) return;
      const bad = (id, text) => { const f = $(id); f.classList.toggle("bad", !!text); f.querySelector("small").textContent = text || ""; return !!text; };
      // проверки до обращения к серверу
      let err = bad("#fUser", !user ? t("login.err.user.empty") : /\s/.test(user) ? t("login.err.user.space") : user.length < 3 ? t("login.err.user.short") : "");
      err = bad("#fPass", !pass ? t("login.err.pass.empty") : pass.length < 4 ? t("login.err.pass.short") : "") || err;
      if (err) return;
      if (Date.now() < lockedUntil) return msg(t("login.err.locked", { s: Math.ceil((lockedUntil - Date.now()) / 1000) }));
      if (navigator.onLine === false) return msg(t("login.err.offline"));
      btn.disabled = true;
      try {
        const rows = await signIn(user, pass, $("#clServer").value, (text) => msg(text + "…", true));
        fails = 0; authLost = false;
        if (rows.length === 1) await finishBind(rows[0], msg); else chooseInverter(rows);
      } catch (e) {
        if (e instanceof AuthError) { if (++fails >= 3) { lockedUntil = Date.now() + 30000; fails = 0; } msg(t("login.err.password")); }
        else if (e instanceof ApiError && e.message === "noinverter") msg(t("login.err.noinverter"));
        else msg(t("login.err.server"));
      } finally { if (btn.isConnected) btn.disabled = false; }
    };
  }
  function chooseInverter(rows) {
    over.innerHTML = `<div class="cl-card"><h1>${t("pick.title")}</h1><p>${t("pick.intro")}</p>${rows.map((r, i) => `<button class="cl-inv" data-i="${i}"><b>${esc(r.deviceTypeText || t("pick.inverter"))} · ${esc(r.serialNum)}</b><span>${esc(r.plantName || "")}${r.lost ? " · " + t("pick.offline") : ""}</span></button>`).join("")}<div class="cl-msg info" id="clMsg" hidden></div></div>`;
    let picking = false;
    over.querySelectorAll(".cl-inv").forEach((b) => { b.onclick = async () => {
      if (picking) return; picking = true;
      const msg = (text) => { const m = $("#clMsg"); if (m) { m.hidden = !text; m.textContent = text || ""; } };
      try { await finishBind(rows[+b.dataset.i], msg); } catch (e) { picking = false; msg(t("login.err.server")); }
    }; });
  }
  async function finishBind(row, msg) {
    await bindInverter(row, (text) => msg(text + "…", true));
    confirmSetup();
    tick(true);
  }
  function confirmSetup() {
    // что подставить: уже подтверждённое владельцем для этого инвертора → оценка по истории → сообщение инвертора
    const known = S.capSerial === acc.serial;
    const guess = known ? S.batteryKwh : acc.estKwh || acc.guessKwh || S.batteryKwh;
    over.hidden = false;
    over.innerHTML = `<form class="cl-card" novalidate>
      <h1>${t("setup.title")}</h1>
      <p>${t("setup.found", { model: `<b>${esc(acc.model || t("pick.inverter"))}</b>${acc.plant ? " · " + esc(acc.plant) : ""}` })}</p>
      <label class="cl-f" id="fKwh"><span>${t("set.batteryKwh")}</span><input id="clKwh" inputmode="decimal" maxlength="7" value="${dec(guess)}"><small></small>
        <em>${known ? t("setup.capacity.known") : acc.estKwh ? t("setup.capacity.estimated", { v: dec(acc.estKwh), r: acc.guessKwh ? dec(acc.guessKwh) : "—" }) : acc.guessKwh ? t("setup.capacity.reported", { v: dec(acc.guessKwh) }) : t("setup.capacity.unknown")}</em></label>
      <label class="cl-f"><span>${t("set.tariff")}</span><select id="clTariff"><option value="base">${t("setup.tariff.base", { p: dec(S.priceBase) })}</option><option value="electro">${t("setup.tariff.electro", { p: dec(S.priceElectro), l: S.electroLimit })}</option><option value="none">${t("setup.tariff.none")}</option></select>
        <em>${t("setup.tariff.hint")}</em></label>
      <button class="cl-btn">${t("setup.done")}</button></form>`;
    $("#clTariff").value = S.showCost ? S.tariffMode : "none";
    over.querySelector("form").onsubmit = (ev) => {
      ev.preventDefault();
      const v = parseNum($("#clKwh").value), [lo, hi] = LIMITS.batteryKwh;
      if (!(v >= lo && v <= hi)) { $("#fKwh").classList.add("bad"); $("#fKwh").querySelector("small").textContent = t("set.err.range", { lo: dec(lo), hi: dec(hi) }); return; }
      S.batteryKwh = v; S.capSerial = acc.serial; S.showCost = $("#clTariff").value !== "none"; if (S.showCost) S.tariffMode = $("#clTariff").value; saveSettings();
      if (S.showCost !== costShown) return reopenSettings();
      over.hidden = true; over.innerHTML = ""; build(); renderSettings();
    };
  }

  // --- шестерёнка и экран настроек (последний экран панели)
  const GEAR = '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3.2"/><path d="M12 2.8v2.4M12 18.8v2.4M2.8 12h2.4M18.8 12h2.4M5.5 5.5l1.7 1.7M16.8 16.8l1.7 1.7M5.5 18.5l1.7-1.7M16.8 7.2l1.7-1.7"/></svg>';
  const gear = document.createElement("button");
  gear.className = "cl-gear"; gear.innerHTML = GEAR + (DEMO ? `<span class="cl-demo-tag">${t("demo.tag")}</span>` : "");
  document.body.appendChild(gear);
  const settingsPage = () => $("#settingsPage") || [...document.querySelectorAll(".page")].pop();
  gear.onclick = () => {
    const last = document.querySelectorAll(".page").length - 1;
    if (document.body.classList.contains("blackout")) { if (!document.body.classList.toggle("peek")) return; }
    if (window.go) window.go(last);
  };
  // сеть вернулась — режим «панель поверх аварийного экрана» больше не нужен
  setInterval(() => { if (!document.body.classList.contains("blackout")) document.body.classList.remove("peek"); }, 2000);

  function renderSettings() {
    const pg = settingsPage();
    if (!pg || !acc) return;
    const numField = (id, label, hint) => `<label class="cl-f" id="f_${id}"><span>${label}</span><input data-k="${id}" inputmode="decimal" maxlength="9" value="${dec(S[id])}"><small></small>${hint ? `<em>${hint}</em>` : ""}</label>`;
    const opt = (v, label) => `<option value="${v}">${label}</option>`;
    pg.classList.add("cl-set");
    pg.innerHTML = `<div class="title"><h2>${t("set.title")}</h2><span></span></div>
      ${DEMO ? `<div class="cl-msg warn" style="margin-top:.8rem">${t("demo.banner")}</div>
      <button class="cl-btn" id="clDemoOut">${t(window.DemoPortal.outage ? "demo.outage.off" : "demo.outage.on")}</button>
      <button class="cl-btn ghost" id="clDemoExit">${t("demo.exit")}</button>` : ""}
      <h3>${t("set.sec.inverter")}</h3>
      <div class="cl-acc"><b>${esc(acc.model || t("pick.inverter"))}</b>${t("set.serial", { sn: esc(acc.serial) })}${acc.plant ? "<br>" + esc(acc.plant) : ""}</div>
      <button class="cl-btn" id="clInverter" style="margin-top:.7rem">${t("set.inverter.open")}</button>
      <em class="cl-note" style="display:block;text-align:left;margin-top:.5rem">${t("set.inverter.hint")}</em>
      <h3>${t("set.sec.support")}</h3>
      ${supportHtml()}
      <h3>${t("set.sec.source")}</h3>
      <div class="cl-acc">${t("src.cloud")}</div>
      <button class="cl-btn ghost" id="clRefresh">${t("set.refresh")}</button>
      <h3>${t("set.sec.tariff")}</h3>
      <label class="cl-sw"><span>${t("set.showCost")}</span><input type="checkbox" data-k="showCost"></label>
      <div ${S.showCost ? "" : "hidden"}>
      <label class="cl-f"><span>${t("set.tariffMode")}</span><select data-k="tariffMode">${opt("base", t("set.tariff.base"))}${opt("electro", t("set.tariff.electro"))}</select></label>
      <div class="cl-row">${numField("priceBase", t("set.priceBase"))}${numField("priceElectro", t("set.priceElectro"))}</div>
      ${numField("electroLimit", t("set.electroLimit"), t("set.electroLimit.hint"))}
      </div>
      <h3>${t("set.sec.calc")}</h3>
      <div class="cl-row">${numField("batteryKwh", t("set.batteryKwh"))}${numField("cutoff", t("set.cutoff"))}</div>
      ${numField("overloadW", t("set.overloadW"), t("set.calc.hint"))}
      <h3>${t("set.sec.solar")}</h3>
      <label class="cl-f"><span>${t("set.solar")}</span><select data-k="solar">${CHOICES.solar.map((v) => opt(v, t("set.solar." + v))).join("")}</select><em>${t("set.solar.hint")}</em></label>
      <h3>${t("set.sec.screen")}</h3>
      <label class="cl-f"><span>${t("set.lang")}</span><select data-k="lang">${I18N.langs.map(([v, name]) => opt(v, name)).join("")}</select></label>
      <label class="cl-f"><span>${t("set.orient")}</span><select data-k="orient">${CHOICES.orient.map((v) => opt(v, t("set.orient." + v))).join("")}</select></label>
      <label class="cl-sw"><span>${t("set.keepOn")}</span><input type="checkbox" data-k="keepOn"></label>
      <label class="cl-sw"><span>${t("set.nightDim")}</span><input type="checkbox" data-k="nightDim"></label>
      <div class="cl-saved" id="clSaved"></div>
      <h3>${t("set.sec.account")}</h3>
      <div class="cl-acc">${DEMO ? t("demo.account") : t("set.account", { user: `<b style="display:inline">${esc(acc.user)}</b>`, server: esc(t("server." + acc.server)) })}</div>
      <button class="cl-btn ghost" id="clReset">${t("set.reset")}</button>
      <button class="cl-btn ghost" id="clOut">${t("set.logout")}</button>
      <h3>${t("set.sec.about")}</h3>
      <div class="cl-acc"><b>${DEV.appName} ${esc(N.version())}</b>${t("about.unofficial")}<br><br>
        ${t("about.developer")}: ${esc(DEV.name)}<br>
        <button class="cl-link" data-open="${DEV.github}">${DEV.github.replace("https://", "")}</button><br>
        <button class="cl-link" data-open="mailto:${DEV.email}">${DEV.email}</button><br>
        <button class="cl-link" data-open="tel:${DEV.phone}">${DEV.phone}</button></div>
      <button class="cl-btn ghost" id="clTerms">${t("about.terms")}</button>`;
    pg.querySelectorAll("[data-open]").forEach((b) => { b.onclick = () => N.open(b.dataset.open); });
    bindSupport(pg);
    const saved =() => { $("#clSaved").textContent = t("set.saved"); clearTimeout(renderSettings.timer); renderSettings.timer = setTimeout(() => { const el = $("#clSaved"); if (el) el.textContent = ""; }, 1800); };
    pg.querySelectorAll("[data-k]").forEach((el) => {
      const k = el.dataset.k;
      if (el.type === "checkbox") el.checked = !!S[k]; else if (el.tagName === "SELECT") el.value = S[k];
      el.onchange = () => {
        if (el.type === "checkbox") S[k] = el.checked;
        else if (el.tagName === "SELECT") { if (!CHOICES[k].includes(el.value)) return; S[k] = el.value; }
        else {
          const v = parseNum(el.value), [lo, hi] = LIMITS[k], f = $("#f_" + k), ok = v >= lo && v <= hi;
          f.classList.toggle("bad", !ok); f.querySelector("small").textContent = ok ? "" : t("set.err.range", { lo: dec(lo), hi: dec(hi) });
          if (!ok) return;
          S[k] = k === "cutoff" || k === "overloadW" || k === "electroLimit" ? Math.round(v) : v;
        }
        saveSettings();
        if (k === "lang") return reopenSettings();
        if (S.showCost !== costShown) return reopenSettings();
        build(); nightDim(); saved();
      };
    });
    $("#clInverter").onclick = () => { if (window.InverterSettings) window.InverterSettings.open(); };
    $("#clRefresh").onclick = async () => { const b = $("#clRefresh"); b.disabled = true; b.textContent = t("set.refresh.busy"); await tick(true); if (b.isConnected) { b.disabled = false; b.textContent = t("set.refresh"); } };
    $("#clReset").onclick = () => { const keep = { lang: S.lang, accepted: S.accepted, batteryKwh: S.batteryKwh, cutoff: S.cutoff, overloadW: S.overloadW, capSerial: S.capSerial, pvSeen: S.pvSeen }; S = Object.assign({}, DEFAULTS, keep); saveSettings(); if (S.showCost !== costShown) return reopenSettings(); build(); renderSettings(); };
    if (DEMO) {
      $("#clDemoExit").onclick = exitDemo;
      $("#clDemoOut").onclick = () => { window.DemoPortal.outage = !window.DemoPortal.outage; document.body.classList.remove("peek"); cloud.at = 0; tick(true).then(() => { renderSettings(); if (window.go) window.go(0, false); }); };
    }
    $("#clOut").onclick = () => { if (DEMO) return exitDemo(); N.clearAccount(); acc = null; cache.data = null; cache.rt = null; location.reload(); };
    $("#clTerms").onclick = () => showTerms(true);
    const tab = $("#tabSettings"); if (tab) tab.onclick = gear.onclick;
  }

  // ---------------------------------------------------------------- для раздела настроек инвертора
  window.App = { demo: DEMO, api, page, t, esc, dec, parseNum, get acc() { return acc; }, get settings() { return S; }, NetError, AuthError, ApiError,
    setCutoff(v) { if (v >= 0 && v <= 90) { S.cutoff = Math.round(v); saveSettings(); build(); } } };

  // ---------------------------------------------------------------- запуск
  // вырез камеры и системные панели: приложение сообщает отступы, страница держит в них содержимое
  window.__insets = (a, b, c, d) => ["--sat", "--sab", "--sal", "--sar"].forEach((k, i) => document.documentElement.style.setProperty(k, [a, b, c, d][i] + "px"));
  function nightDim() {
    const h = new Date().getHours(), outage = cache.data && !cache.data.now.grid_ok;
    N.setBrightness(S.nightDim && (h >= 23 || h < 7) && !outage ? 0.02 : -1);
  }
  setInterval(nightDim, 60000); setTimeout(nightDim, 3000);
  N.applySettings();
  window.addEventListener("load", () => {
    N.ready();
    if (!S.accepted) return showTerms(false);
    if (acc && acc.serial) {
      renderSettings(); tick(true);
      setTimeout(refreshSupportIfStale, DEMO ? 300 : 8000);   // после первых показаний, чтобы не мешать им
      if (sessionStorage.getItem("openSettings")) { sessionStorage.removeItem("openSettings"); setTimeout(() => window.go && window.go(document.querySelectorAll(".page").length - 1, false), 300); }
    } else showLogin();
  });
  setInterval(() => tick(false), TICK_MS);
  setInterval(backfill, 25000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) tick(false); });
})();
