"use strict";
// Настройки инвертора и аккумулятора.
// Что показывать, определяется для конкретного устройства: параметр выводится, только если он есть на странице
// настроек этой модели у производителя И инвертор вернул его значение. Тексты и подсказки — из собственного
// справочника (три языка). Параметры, которых в справочнике нет, не показываются: менять вслепую то, что не описано, нельзя.
// Каждая запись: проверка значения → подтверждение «было → станет» → запись → повторное чтение с инвертора.
(function () {
  const A = window.App;
  if (!A) return;
  const t = window.t, esc = A.esc, $ = (s) => document.querySelector(s);
  const READ_BLOCKS = [[0, 127], [127, 127], [240, 127]];
  const WRITE_GAP_MS = 2500;

  // ---------------------------------------------------------------- справочник параметров
  const soc = (v) => v.FUNC_SNA_BAT_DISCHARGE_CONTROL !== false;      // управление разрядом по уровню заряда
  const volt = (v) => v.FUNC_SNA_BAT_DISCHARGE_CONTROL === false;     // …по напряжению
  const acType = (v) => +v.BIT_AC_CHARGE_TYPE, genType = (v) => +v.BIT_GENERATOR_CHARGE_TYPE;
  const acFree = (v) => v.FUNC_BATTERY_BACKUP_CTRL !== true;
  const period = (g, base, n, extra) => {
    const sfx = n ? "_" + n : "";
    return Object.assign({ g, kind: "period", p: base + "_PERIOD" + sfx, start: base + "_START_TIME" + sfx, end: base + "_END_TIME" + sfx, n: (n || 0) + 1 }, extra);
  };
  const genPeriod = (n) => ({ g: "gen", kind: "period", p: "HOLD_GEN_PERIOD_" + n, start: "HOLD_GEN_START_TIME_" + n, end: "HOLD_GEN_END_TIME_" + n, n });
  const CATALOG = [
    // совместная работа с сетью
    { g: "hybrid", p: "FUNC_TAKE_LOAD_TOGETHER", kind: "func", when: (v) => +v.HOLD_MODEL_rule !== 5 },
    { g: "hybrid", p: "FUNC_FEED_IN_GRID_EN", kind: "func", danger: true, when: (v) => +v.HOLD_MODEL_rule !== 5 },
    { g: "hybrid", p: "HOLD_FEED_IN_GRID_POWER_PERCENT", kind: "num", unit: "pct", int: true, min: 0, max: 100, when: (v) => +v.HOLD_MODEL_rule !== 5 },
    // заряд от сети
    { g: "ac", p: "BIT_AC_CHARGE_TYPE", kind: "sel", options: [0, 1, 2, 3, 4, 5], on: acFree },
    { g: "ac", p: "HOLD_AC_CHARGE_BATTERY_CURRENT", kind: "num", unit: "a", int: true, min: 0, max: 150, on: (v) => acType(v) !== 0 },
    period("ac", "HOLD_AC_CHARGE", 0, { on: (v) => acFree(v) && [1, 4, 5].includes(acType(v)) }),
    period("ac", "HOLD_AC_CHARGE", 1, { on: (v) => acFree(v) && [1, 4, 5].includes(acType(v)) }),
    period("ac", "HOLD_AC_CHARGE", 2, { on: (v) => acFree(v) && [1, 4, 5].includes(acType(v)) }),
    { g: "ac", p: "HOLD_AC_CHARGE_START_BATTERY_SOC", kind: "num", unit: "pct", int: true, min: 1, max: 90, on: (v) => [3, 5].includes(acType(v)), below: "HOLD_AC_CHARGE_END_BATTERY_SOC" },
    { g: "ac", p: "HOLD_AC_CHARGE_END_BATTERY_SOC", kind: "num", unit: "pct", int: true, min: 20, max: 100, on: (v) => [3, 5].includes(acType(v)), above: "HOLD_AC_CHARGE_START_BATTERY_SOC" },
    { g: "ac", p: "HOLD_AC_CHARGE_START_BATTERY_VOLTAGE", kind: "num", unit: "v", min: 38.4, max: 57, danger: true, on: (v) => [2, 4].includes(acType(v)), below: "HOLD_AC_CHARGE_END_BATTERY_VOLTAGE" },
    { g: "ac", p: "HOLD_AC_CHARGE_END_BATTERY_VOLTAGE", kind: "num", unit: "v", min: 48, max: 59, danger: true, on: (v) => [2, 4].includes(acType(v)), above: "HOLD_AC_CHARGE_START_BATTERY_VOLTAGE" },
    // приоритет сети
    { g: "acfirst", p: "HOLD_FORCED_CHG_SOC_LIMIT", kind: "num", unit: "pct", int: true, min: 1, max: 100, on: soc },
    { g: "acfirst", p: "_12K_HOLD_CHARGE_FIRST_VOLT", kind: "num", unit: "v", min: 40, max: 59.5, danger: true, on: volt },
    period("acfirst", "HOLD_AC_FIRST", 0), period("acfirst", "HOLD_AC_FIRST", 1), period("acfirst", "HOLD_AC_FIRST", 2),
    // принудительный разряд
    { g: "forced", p: "FUNC_FORCED_DISCHG_EN", kind: "func", danger: true },
    { g: "forced", p: "HOLD_FORCED_DISCHG_POWER_CMD", kind: "num", unit: "kw", min: 0, max: 25.5, capRated: true },
    { g: "forced", p: "HOLD_FORCED_DISCHG_SOC_LIMIT", kind: "num", unit: "pct", int: true, min: 0, max: 100, on: soc },
    { g: "forced", p: "_12K_HOLD_STOP_DISCHG_VOLT", kind: "num", unit: "v", min: 40, max: 56, danger: true, on: volt },
    period("forced", "HOLD_FORCED_DISCHARGE", 0), period("forced", "HOLD_FORCED_DISCHARGE", 1), period("forced", "HOLD_FORCED_DISCHARGE", 2),
    // заряд аккумулятора
    { g: "charge", p: "HOLD_LEAD_ACID_CHARGE_RATE", kind: "num", unit: "a", int: true, min: 0, max: 110, danger: true },
    { g: "charge", p: "HOLD_LEAD_ACID_CHARGE_VOLT_REF", kind: "num", unit: "v", min: 50, max: 58, danger: true },
    { g: "charge", p: "HOLD_SYSTEM_CHARGE_SOC_LIMIT", kind: "num", unit: "pct", int: true, min: 10, max: 100 },
    { g: "charge", p: "HOLD_SYSTEM_CHARGE_VOLT_LIMIT", kind: "num", unit: "v", min: 40, max: 59.5, danger: true },
    // разряд аккумулятора
    { g: "discharge", p: "FUNC_SNA_BAT_DISCHARGE_CONTROL", kind: "sel", bool: true, options: [true, false], danger: true },
    { g: "discharge", p: "HOLD_LEAD_ACID_DISCHARGE_RATE", kind: "num", unit: "a", int: true, min: 0, max: 110, danger: true },
    { g: "discharge", p: "HOLD_BATTERY_WARNING_SOC", kind: "num", unit: "pct", int: true, min: 0, max: 90, on: soc },
    { g: "discharge", p: "HOLD_SOC_LOW_LIMIT_EPS_DISCHG", kind: "num", unit: "pct", int: true, min: 0, max: 90, danger: true, on: soc, notAbove: "HOLD_DISCHG_CUT_OFF_SOC_EOD" },
    { g: "discharge", p: "HOLD_DISCHG_CUT_OFF_SOC_EOD", kind: "num", unit: "pct", int: true, min: 0, max: 90, danger: true, on: soc, notBelow: "HOLD_SOC_LOW_LIMIT_EPS_DISCHG" },
    { g: "discharge", p: "HOLD_BATTERY_WARNING_VOLTAGE", kind: "num", unit: "v", min: 40, max: 50, on: volt },
    { g: "discharge", p: "HOLD_LEAD_ACID_DISCHARGE_CUT_OFF_VOLT", kind: "num", unit: "v", min: 40, max: 50, danger: true, on: volt, notAbove: "HOLD_ON_GRID_EOD_VOLTAGE" },
    { g: "discharge", p: "HOLD_ON_GRID_EOD_VOLTAGE", kind: "num", unit: "v", min: 40, max: 56, danger: true, on: volt, notBelow: "HOLD_LEAD_ACID_DISCHARGE_CUT_OFF_VOLT" },
    // генератор
    { g: "gen", p: "BIT_GENERATOR_CHARGE_TYPE", kind: "sel", options: [0, 1] },
    { g: "gen", p: "OFF_GRID_HOLD_GEN_CHG_START_SOC", kind: "num", unit: "pct", int: true, min: 1, max: 90, on: (v) => genType(v) === 1, below: "OFF_GRID_HOLD_GEN_CHG_END_SOC" },
    { g: "gen", p: "OFF_GRID_HOLD_GEN_CHG_END_SOC", kind: "num", unit: "pct", int: true, min: 20, max: 100, on: (v) => genType(v) === 1, above: "OFF_GRID_HOLD_GEN_CHG_START_SOC" },
    { g: "gen", p: "OFF_GRID_HOLD_GEN_CHG_START_VOLT", kind: "num", unit: "v", min: 38.4, max: 57, danger: true, on: (v) => genType(v) === 0, below: "OFF_GRID_HOLD_GEN_CHG_END_VOLT" },
    { g: "gen", p: "OFF_GRID_HOLD_GEN_CHG_END_VOLT", kind: "num", unit: "v", min: 48, max: 59, danger: true, on: (v) => genType(v) === 0, above: "OFF_GRID_HOLD_GEN_CHG_START_VOLT" },
    { g: "gen", p: "OFF_GRID_HOLD_MAX_GEN_CHG_BAT_CURR", kind: "num", unit: "a", int: true, min: 0, max: 110 },
    { g: "gen", p: "HOLD_MAX_GENERATOR_INPUT_POWER", kind: "num", unit: "w", int: true, min: 0, max: 7370 },
    { g: "gen", p: "_12K_HOLD_GEN_COOL_DOWN_TIME", kind: "num", unit: "min", readOnly: true },   // масштаб значения на портале противоречив — только просмотр
    genPeriod(1), genPeriod(2),
  ];
  const GROUPS = ["ac", "acfirst", "discharge", "charge", "forced", "hybrid", "gen", "other"];
  const timeKeys = (timeParam) => [timeParam.replace("_TIME", "_HOUR"), timeParam.replace("_TIME", "_MINUTE")];

  // ---------------------------------------------------------------- состояние
  const st = { values: null, readAt: 0, page: null, busy: false, lastWrite: 0, open: {}, warned: false, error: "" };
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  // Страница настроек этой модели: какие параметры у неё есть, их диапазоны и названия.
  function parsePage(html) {
    const doc = new DOMParser().parseFromString(html, "text/html"), info = { params: new Set(), range: {}, label: {}, options: {} };
    const labelOf = (el) => {
      const holder = el.closest(".paramSetHolder") || el.closest(".form-group") || el.parentElement, lab = holder && holder.querySelector("label");
      if (!lab) return "";
      const c = lab.cloneNode(true); c.querySelectorAll("a").forEach((a) => a.remove());
      return c.textContent.replace(/\s+/g, " ").trim();
    };
    doc.querySelectorAll("[holdParam]").forEach((el) => {
      const p = el.getAttribute("holdParam"); info.params.add(p);
      const m = /^\[\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*\]$/.exec(el.getAttribute("placeholder") || "");
      if (m && !info.range[p]) info.range[p] = [parseFloat(m[1]), parseFloat(m[2])];
      if (!info.label[p]) info.label[p] = labelOf(el);
    });
    doc.querySelectorAll("[functionParam]").forEach((el) => { const p = el.getAttribute("functionParam"); info.params.add(p); if (!info.label[p]) info.label[p] = labelOf(el.querySelector("label") ? el.querySelector("label") : el); });
    doc.querySelectorAll("[bitParam]").forEach((el) => {
      const p = el.getAttribute("bitParam"); info.params.add(p);
      if (!info.options[p]) info.options[p] = [...el.querySelectorAll("option")].map((o) => o.value).filter((v) => /^\d+$/.test(v)).map(Number);
    });
    doc.querySelectorAll("[timeParam]").forEach((el) => info.params.add(el.getAttribute("timeParam")));
    return info.params.size >= 3 ? info : null;
  }

  async function readAll(onStep) {
    const acc = A.acc, values = {};
    for (let i = 0; i < READ_BLOCKS.length; i++) {
      if (onStep) onStep(i + 1, READ_BLOCKS.length);
      let ok = false, last = "";
      for (let attempt = 0; attempt < 3 && !ok; attempt++) {
        if (i || attempt) await sleep(1000);
        const r = await A.api("/web/maintain/remoteRead/read", { inverterSn: acc.serial, startRegister: READ_BLOCKS[i][0], pointNumber: READ_BLOCKS[i][1] });
        if (r.success) { Object.assign(values, r); ok = true; } else last = r.msg || "";
      }
      if (!ok) throw new A.ApiError(last || "REMOTE_READ_ERROR");
    }
    if (values.inverterSn && values.inverterSn !== acc.serial) throw new A.ApiError("WRONG_DEVICE");
    return values;
  }

  // ---------------------------------------------------------------- что и как показывать
  const has = (key) => st.values[key] !== undefined && st.values[key] !== null && st.values[key] !== "";
  function present(e) {
    const v = st.values, onPage = (p) => !st.page || st.page.params.has(p);
    if (e.when && !e.when(v)) return false;
    if (e.kind === "period") return onPage(e.start) && onPage(e.end) && [...timeKeys(e.start), ...timeKeys(e.end)].every(has);
    return onPage(e.p) && has(e.p);
  }
  function bounds(e) {
    let lo = e.min, hi = e.max;
    const pr = st.page && st.page.range[e.p];
    if (pr && pr[0] < pr[1]) { lo = Math.max(lo, pr[0]); hi = Math.min(hi, pr[1]); }
    if (e.capRated && A.acc.ratedW) hi = Math.min(hi, Math.round(A.acc.ratedW / 100) / 10);
    const cur = parseFloat(st.values[e.p]);
    if (Number.isFinite(cur)) { lo = Math.min(lo, cur); if (!e.capRated) hi = Math.max(hi, Math.min(cur, e.max * 2)); }   // текущее значение инвертора всегда допустимо
    return [lo, hi];
  }
  const unit = (e) => (e.unit ? t("inv.u." + e.unit) : "");
  const hhmm = (timeParam) => { const [h, m] = timeKeys(timeParam).map((k) => parseInt(st.values[k], 10)); return Number.isInteger(h) && Number.isInteger(m) ? String(h).padStart(2, "0") + ":" + String(m).padStart(2, "0") : "--:--"; };
  function shown(e) {
    const v = st.values;
    if (e.kind === "func") return t(v[e.p] === true ? "inv.on" : "inv.off");
    if (e.kind === "sel") return t(`inv.o.${e.p}.${v[e.p]}`);
    if (e.kind === "period") { const a = hhmm(e.start), b = hhmm(e.end); return a === b ? t("inv.period.off") : `${a} – ${b}`; }
    return `${A.dec(v[e.p])} ${unit(e)}`.trim();
  }
  const label = (e) => (e.kind === "period" ? t("inv.period", { n: e.n }) : t("inv.p." + e.p));
  const hint = (e) => { const k = e.kind === "period" ? "inv.h." + e.start.replace(/_START_TIME.*/, "_PERIOD") : "inv.h." + e.p, s = t(k); return s === k ? "" : s; };

  // ---------------------------------------------------------------- экран
  const css = document.createElement("style");
  css.textContent = `
  .inv { position: fixed; inset: 0; z-index: 15; display: flex; flex-direction: column; background: #080b14; color: var(--ink); padding: var(--sat) var(--sar) 0 var(--sal); touch-action: pan-y; }
  .inv-head { display: flex; align-items: center; gap: .6rem; padding: .9rem 1rem .7rem; border-bottom: 1px solid var(--glass-line); }
  .inv-head h2 { flex: 1; margin: 0; font-size: 1.2rem; font-weight: 650; }
  .inv-head button { appearance: none; border: 1px solid var(--glass-line); background: rgba(255,255,255,.06); color: var(--ink); font: inherit; font-size: .9rem; border-radius: .9rem; padding: .55rem .9rem; }
  .inv-head button[disabled] { opacity: .45; }
  .inv-body { flex: 1; overflow-y: auto; padding: 1rem 1rem calc(var(--sab) + 2rem); -webkit-overflow-scrolling: touch; }
  .inv-body > * { max-width: 44rem; margin-left: auto; margin-right: auto; }
  .inv-note { padding: .8rem 1rem; border-radius: 1rem; font-size: .88rem; line-height: 1.4; margin-bottom: .9rem; background: rgba(250,178,25,.1); border: 1px solid rgba(250,178,25,.4); color: var(--ink-2); }
  .inv-note.err { background: rgba(239,77,77,.13); border-color: rgba(239,77,77,.5); } .inv-note.info { background: rgba(75,151,240,.1); border-color: rgba(75,151,240,.4); }
  .inv-meta { color: var(--ink-3); font-size: .8rem; margin-top: 0; margin-bottom: .9rem; }
  .inv-g { border: 1px solid var(--glass-line); border-radius: 1.2rem; background: rgba(255,255,255,.035); margin-bottom: .8rem; overflow: hidden; }
  .inv-gh { display: flex; width: 100%; align-items: center; gap: .8rem; appearance: none; border: 0; background: none; color: var(--ink); font: inherit; text-align: left; padding: 1rem; }
  .inv-gh b { flex: 1; font-size: 1.02rem; font-weight: 650; } .inv-gh span { display: block; font-weight: 400; font-size: .8rem; color: var(--ink-3); margin-top: .15rem; line-height: 1.3; }
  .inv-gh i { font-style: normal; color: var(--ink-3); transition: transform .3s; } .inv-g.open .inv-gh i { transform: rotate(90deg); }
  .inv-rows { display: none; border-top: 1px solid var(--glass-line); } .inv-g.open .inv-rows { display: block; }
  .inv-r { display: flex; width: 100%; align-items: center; gap: .8rem; appearance: none; border: 0; border-bottom: 1px solid rgba(255,255,255,.06); background: none; color: var(--ink); font: inherit; text-align: left; padding: .8rem 1rem; }
  .inv-r:last-child { border-bottom: 0; } .inv-r span { flex: 1; font-size: .93rem; line-height: 1.3; }
  .inv-r b { font-size: .98rem; font-weight: 650; white-space: nowrap; } .inv-r i { font-style: normal; color: var(--ink-3); }
  .inv-r.dim span, .inv-r.dim b { color: var(--ink-3); } .inv-r small { display: block; color: var(--ink-3); font-size: .74rem; margin-top: .15rem; }
  .inv-sheet { position: fixed; inset: 0; z-index: 16; display: grid; place-items: end center; background: rgba(0,0,0,.6); padding: 0 0 0; }
  .inv-card { width: min(100%, 30rem); max-height: 92vh; overflow-y: auto; padding: 1.4rem 1.3rem calc(var(--sab) + 1.2rem); border-radius: 1.6rem 1.6rem 0 0; background: #121624; border: 1px solid var(--glass-line); }
  @media (min-width: 40rem) { .inv-sheet { place-items: center; } .inv-card { border-radius: 1.6rem; } }
  .inv-card h3 { margin: 0 0 .5rem; font-size: 1.15rem; } .inv-card p { margin: 0 0 1rem; color: var(--ink-2); font-size: .9rem; line-height: 1.42; }
  .inv-card .cur { color: var(--ink-3); font-size: .85rem; margin-bottom: .8rem; }
  .inv-in { display: flex; align-items: center; gap: .6rem; margin-bottom: .3rem; }
  .inv-in input, .inv-in select { flex: 1; min-width: 0; padding: .85rem .95rem; border-radius: .9rem; border: 1px solid var(--glass-line); background: rgba(255,255,255,.06); color: var(--ink); font: inherit; font-size: 1.15rem; outline: none; color-scheme: dark; -webkit-user-select: text; user-select: text; }
  .inv-in select option { background: #121624; } .inv-in input:focus, .inv-in select:focus { border-color: var(--grid); }
  .inv-in em { font-style: normal; color: var(--ink-3); } .inv-err { color: var(--crit); font-size: .8rem; min-height: 1.2em; margin-bottom: .6rem; } .inv-range { color: var(--ink-3); font-size: .78rem; margin-bottom: .2rem; }
  .inv-diff { display: grid; grid-template-columns: 1fr auto 1fr; gap: .6rem; align-items: center; margin: 0 0 1rem; text-align: center; }
  .inv-diff div { padding: .7rem .4rem; border-radius: .9rem; background: rgba(255,255,255,.05); border: 1px solid var(--glass-line); } .inv-diff div.new { border-color: var(--grid); background: rgba(75,151,240,.14); }
  .inv-diff small { display: block; color: var(--ink-3); font-size: .7rem; text-transform: uppercase; letter-spacing: .06em; } .inv-diff b { font-size: 1.1rem; }
  .inv-btns { display: grid; grid-template-columns: 1fr 1fr; gap: .6rem; }
  .inv-toast { position: fixed; left: 50%; bottom: calc(var(--sab) + 1.5rem); transform: translateX(-50%); z-index: 17; padding: .7rem 1.1rem; border-radius: 1rem; background: #1b2233; border: 1px solid var(--good); font-size: .9rem; max-width: 90vw; text-align: center; }
  .inv-toast.err { border-color: var(--crit); }`;
  document.head.appendChild(css);

  let root = null;
  function toast(text, err) {
    document.querySelectorAll(".inv-toast").forEach((x) => x.remove());
    const el = document.createElement("div"); el.className = "inv-toast" + (err ? " err" : ""); el.textContent = text;
    document.body.appendChild(el); setTimeout(() => el.remove(), err ? 6000 : 3000);
  }
  function errorText(e) {
    if (e instanceof A.NetError) return t("inv.err.net");
    if (e instanceof A.AuthError) return t("inv.err.auth");
    const code = String(e && e.message || ""), key = "inv.err." + code, s = t(key);
    return s === key ? t("inv.err.unknown", { code: code || "?" }) : s;
  }

  function render() {
    if (!root) return;
    const body = root.querySelector(".inv-body"), refresh = root.querySelector("#invRefresh");
    refresh.disabled = st.busy;
    if (!st.values) {
      body.innerHTML = st.error ? `<div class="inv-note err">${esc(st.error)}</div><button class="cl-btn" id="invRetry">${t("inv.retry")}</button>`
        : `<div class="inv-note info" id="invProgress">${t("inv.reading")}</div>`;
      const retry = body.querySelector("#invRetry"); if (retry) retry.onclick = () => load();
      return;
    }
    const known = new Set(), groups = {};
    for (const e of CATALOG) {
      [e.p, e.start, e.end].filter(Boolean).forEach((p) => known.add(p));
      if (present(e)) (groups[e.g] = groups[e.g] || []).push(e);
    }
    const when = new Date(st.readAt).toLocaleTimeString(I18N.locale, { hour: "2-digit", minute: "2-digit" });
    let html = `<div class="inv-note">${t(A.demo ? "inv.warning.demo" : "inv.warning")}</div><p class="inv-meta">${t("inv.meta", { model: esc(A.acc.model || ""), time: when })}</p>`;
    if (!st.page) html += `<div class="inv-note info">${t("inv.nopage")}</div>`;
    for (const g of GROUPS) {
      const list = groups[g]; if (!list || !list.length) continue;
      html += `<div class="inv-g${st.open[g] ? " open" : ""}" data-g="${g}"><button class="inv-gh"><b>${t("inv.g." + g)}<span>${t("inv.gd." + g)}</span></b><i>›</i></button><div class="inv-rows">`;
      for (const e of list) {
        if (e.kind === "raw") { const v = st.values[e.p]; html += `<div class="inv-r dim"><span>${esc(st.page.label[e.p] || e.p)}</span><b>${esc(v === true ? t("inv.on") : v === false ? t("inv.off") : v)}</b></div>`; continue; }
        const off = e.on && !e.on(st.values), ro = e.readOnly;
        html += `<button class="inv-r${off ? " dim" : ""}" data-p="${e.p}"><span>${esc(label(e))}${off ? `<small>${t("inv.unused")}</small>` : ro ? `<small>${t("inv.readonly")}</small>` : ""}</span><b>${esc(shown(e))}</b>${ro ? "" : "<i>›</i>"}</button>`;
      }
      html += "</div></div>";
    }
    if (!Object.keys(groups).length) html += `<div class="inv-note info">${t("inv.empty")}</div>`;
    body.innerHTML = html;
    body.querySelectorAll(".inv-gh").forEach((b) => { b.onclick = () => { const g = b.parentElement.dataset.g; st.open[g] = !st.open[g]; b.parentElement.classList.toggle("open", st.open[g]); }; });
    body.querySelectorAll("button.inv-r").forEach((b) => { b.onclick = () => { const e = CATALOG.find((x) => x.p === b.dataset.p); if (e) edit(e); }; });
  }

  async function load(quiet) {
    if (st.busy) return;
    st.busy = true; st.error = "";
    if (!quiet) st.values = null;
    render();
    try {
      if (!st.page) { try { st.page = parsePage(await A.page("/web/maintain/workingMode/hybrid")); } catch (e) { st.page = null; } }
      const values = await readAll((i, n) => { const el = $("#invProgress"); if (el) el.textContent = t("inv.reading.step", { i, n }); });
      st.values = values; st.readAt = Date.now();
      const cut = parseInt(values.HOLD_SOC_LOW_LIMIT_EPS_DISCHG, 10);
      if (values.FUNC_SNA_BAT_DISCHARGE_CONTROL !== false && cut >= 0) A.setCutoff(cut);   // прогноз автономии следует за настройкой инвертора
    } catch (e) {
      if (quiet) toast(t("inv.err.reread"), true); else st.error = errorText(e);
    } finally { st.busy = false; render(); }
  }

  // ---------------------------------------------------------------- изменение параметра
  function sheet(html) {
    const el = document.createElement("div"); el.className = "inv-sheet"; el.innerHTML = `<div class="inv-card">${html}</div>`;
    el.addEventListener("click", (ev) => { if (ev.target === el) el.remove(); });
    document.body.appendChild(el);
    return el;
  }
  function edit(e) {
    const v = st.values, h = hint(e), off = e.on && !e.on(v);
    let control = "", range = "";
    if (e.readOnly) { sheet(`<h3>${esc(label(e))}</h3>${h ? `<p>${esc(h)}</p>` : ""}<div class="cur">${t("inv.current")}: ${esc(shown(e))}</div><p>${t("inv.readonly.long")}</p><button class="cl-btn" id="invX">${t("common.close")}</button>`).querySelector("#invX").onclick = (ev) => ev.target.closest(".inv-sheet").remove(); return; }
    if (e.kind === "func") control = `<div class="inv-in"><select id="invV"><option value="true">${t("inv.on")}</option><option value="false">${t("inv.off")}</option></select></div>`;
    else if (e.kind === "sel") {
      const allowed = e.bool ? e.options : e.options.filter((o) => !st.page || !st.page.options[e.p] || st.page.options[e.p].includes(o));
      control = `<div class="inv-in"><select id="invV">${allowed.map((o) => `<option value="${o}">${esc(t(`inv.o.${e.p}.${o}`))}</option>`).join("")}</select></div>`;
    } else if (e.kind === "period") control = `<div class="inv-in"><input id="invA" type="time" value="${hhmm(e.start).replace("--:--", "00:00")}"><em>–</em><input id="invB" type="time" value="${hhmm(e.end).replace("--:--", "00:00")}"></div>`;
    else { const [lo, hi] = bounds(e); control = `<div class="inv-in"><input id="invV" inputmode="decimal" maxlength="7" value="${esc(A.dec(v[e.p]))}"><em>${esc(unit(e))}</em></div>`; range = t("inv.range", { lo: A.dec(lo), hi: A.dec(hi), unit: unit(e) }); }
    const el = sheet(`<h3>${esc(label(e))}</h3>${h ? `<p>${esc(h)}</p>` : ""}
      ${off ? `<div class="inv-note">${t("inv.unused.long")}</div>` : ""}
      <div class="cur">${t("inv.current")}: ${esc(shown(e))}</div>${control}
      <div class="inv-range">${esc(e.kind === "period" ? t("inv.period.hint") : range)}</div><div class="inv-err" id="invErr"></div>
      <div class="inv-btns"><button class="cl-btn ghost" id="invCancel" style="margin:0">${t("common.cancel")}</button><button class="cl-btn" id="invNext">${t("inv.next")}</button></div>`);
    const input = el.querySelector("#invV");
    if (input && input.tagName === "SELECT") input.value = String(v[e.p]);
    el.querySelector("#invCancel").onclick = () => el.remove();
    el.querySelector("#invNext").onclick = () => {
      const fail = (text) => { el.querySelector("#invErr").textContent = text; };
      const plan = validate(e, el, fail);
      if (!plan) return;
      el.remove(); confirmWrite(e, plan);
    };
  }
  // Проверка введённого значения. Возвращает план записи: [{path, form, apply(values)}] и текст «станет».
  function validate(e, el, fail) {
    const v = st.values, sn = A.acc.serial, common = { inverterSn: sn, clientType: "WEB", remoteSetType: "NORMAL" };
    if (e.kind === "func" || (e.kind === "sel" && e.bool)) {
      const next = el.querySelector("#invV").value === "true";
      if (next === (v[e.p] === true)) return fail(t("inv.err.same")), null;
      return { text: e.kind === "func" ? t(next ? "inv.on" : "inv.off") : t(`inv.o.${e.p}.${next}`), steps: [{ path: "/web/maintain/remoteSet/functionControl", form: Object.assign({ functionParam: e.p, enable: String(next) }, common), apply: (x) => { x[e.p] = next; } }] };
    }
    if (e.kind === "sel") {
      const next = parseInt(el.querySelector("#invV").value, 10);
      if (!e.options.includes(next)) return fail(t("inv.err.value")), null;
      if (next === +v[e.p]) return fail(t("inv.err.same")), null;
      return { text: t(`inv.o.${e.p}.${next}`), steps: [{ path: "/web/maintain/remoteSet/bitParamControl", form: Object.assign({ bitParam: e.p, value: String(next) }, common), apply: (x) => { x[e.p] = next; } }] };
    }
    if (e.kind === "period") {
      const a = el.querySelector("#invA").value, b = el.querySelector("#invB").value, re = /^([01]\d|2[0-3]):([0-5]\d)$/;
      if (!re.test(a) || !re.test(b)) return fail(t("inv.err.time")), null;
      const steps = [];
      for (const [param, val] of [[e.start, a], [e.end, b]]) {
        if (hhmm(param) === val) continue;
        const [hk, mk] = timeKeys(param), h = parseInt(val.slice(0, 2), 10), m = parseInt(val.slice(3), 10);
        steps.push({ path: "/web/maintain/remoteSet/writeTime", form: Object.assign({ timeParam: param, hour: String(h), minute: String(m) }, common), apply: (x) => { x[hk] = String(h); x[mk] = String(m); } });
      }
      if (!steps.length) return fail(t("inv.err.same")), null;
      return { text: a === b ? t("inv.period.off") : `${a} – ${b}`, steps };
    }
    const raw = el.querySelector("#invV").value, n = A.parseNum(raw), [lo, hi] = bounds(e);
    if (!Number.isFinite(n)) return fail(t("inv.err.number")), null;
    if (e.int && !Number.isInteger(n)) return fail(t("inv.err.int")), null;
    if (!e.int && Math.abs(n * 10 - Math.round(n * 10)) > 1e-6) return fail(t("inv.err.step")), null;
    if (n < lo || n > hi) return fail(t("inv.range", { lo: A.dec(lo), hi: A.dec(hi), unit: unit(e) })), null;
    const other = (k) => (has(k) ? parseFloat(v[k]) : NaN), name = (k) => t("inv.p." + k);
    if (e.below && n >= other(e.below)) return fail(t("inv.err.below", { name: name(e.below), v: A.dec(v[e.below]) })), null;
    if (e.above && n <= other(e.above)) return fail(t("inv.err.above", { name: name(e.above), v: A.dec(v[e.above]) })), null;
    if (e.notAbove && n > other(e.notAbove)) return fail(t("inv.err.notabove", { name: name(e.notAbove), v: A.dec(v[e.notAbove]) })), null;
    if (e.notBelow && n < other(e.notBelow)) return fail(t("inv.err.notbelow", { name: name(e.notBelow), v: A.dec(v[e.notBelow]) })), null;
    if (n === parseFloat(v[e.p])) return fail(t("inv.err.same")), null;
    const text = e.int ? String(n) : String(Math.round(n * 10) / 10);
    return { text: `${A.dec(text)} ${unit(e)}`.trim(), steps: [{ path: "/web/maintain/remoteSet/write", form: Object.assign({ holdParam: e.p, valueText: text }, common), apply: (x) => { x[e.p] = text; } }] };
  }
  function confirmWrite(e, plan) {
    const el = sheet(`<h3>${t("inv.confirm.title")}</h3><p>${esc(label(e))}</p>
      <div class="inv-diff"><div><small>${t("inv.confirm.was")}</small><b>${esc(shown(e))}</b></div><span>→</span><div class="new"><small>${t("inv.confirm.will")}</small><b>${esc(plan.text)}</b></div></div>
      ${e.danger ? `<div class="inv-note">${t("inv.confirm.danger")}</div>` : ""}<p>${t(A.demo ? "inv.confirm.note.demo" : "inv.confirm.note")}</p><div class="inv-err" id="invErr"></div>
      <div class="inv-btns"><button class="cl-btn ghost" id="invCancel" style="margin:0">${t("common.cancel")}</button><button class="cl-btn" id="invApply">${t("inv.confirm.apply")}</button></div>`);
    el.querySelector("#invCancel").onclick = () => el.remove();
    el.querySelector("#invApply").onclick = async () => {
      const btn = el.querySelector("#invApply");
      if (st.busy || btn.disabled) return;
      btn.disabled = true; el.querySelector("#invCancel").disabled = true; btn.textContent = t("inv.confirm.busy");
      st.busy = true;
      try {
        for (const step of plan.steps) {
          const wait = st.lastWrite + WRITE_GAP_MS - Date.now();
          if (wait > 0) await sleep(wait);
          const r = await A.api(step.path, step.form);
          st.lastWrite = Date.now();
          if (!r.success) throw new A.ApiError(r.msg || "REMOTE_SET_ERROR");
          step.apply(st.values);
        }
        el.remove(); st.busy = false; render(); toast(t(A.demo ? "inv.saved.demo" : "inv.saved"));
        setTimeout(() => load(true), 2500);                    // сверяем с тем, что инвертор действительно принял
      } catch (err) {
        st.busy = false;
        el.querySelector("#invErr").textContent = errorText(err);
        btn.disabled = false; el.querySelector("#invCancel").disabled = false; btn.textContent = t("inv.confirm.apply");
        render();
      }
    };
  }

  // ---------------------------------------------------------------- открытие
  function open() {
    if (root || !A.acc || !A.acc.serial) return;
    root = document.createElement("div"); root.className = "inv";
    root.innerHTML = `<div class="inv-head"><button id="invBack">‹ ${t("common.back")}</button><h2>${t("inv.title")}</h2><button id="invRefresh">${t("inv.refresh")}</button></div><div class="inv-body"></div>`;
    document.body.appendChild(root);
    root.querySelector("#invBack").onclick = () => { document.querySelectorAll(".inv-sheet").forEach((x) => x.remove()); root.remove(); root = null; };
    root.querySelector("#invRefresh").onclick = () => load();
    if (st.values && Date.now() - st.readAt < 120000) render(); else load();
  }
  window.InverterSettings = { open };
})();
