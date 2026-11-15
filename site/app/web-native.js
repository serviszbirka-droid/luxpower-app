"use strict";
// Прослойка вместо оболочки Android: приложение на сайте открывается сразу в демо-режиме.
// Запросов в сеть нет: на любой сетевой вызов отвечаем «нет сети». Вход по учётной записи здесь недоступен.
(function () {
  const KEY = "app.settings";
  const store = { get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} } };
  let s = {}; try { s = JSON.parse(store.get(KEY) || "{}") || {}; } catch (e) { s = {}; }
  // язык передаёт сайт параметром ?lang=; дальше его можно сменить в настройках самого приложения
  const q = new URLSearchParams(location.search), lang = q.get("lang");
  if (["uk", "ru", "en"].includes(lang)) s.lang = lang;
  s.accepted = true;
  store.set(KEY, JSON.stringify(s));
  if (lang) { q.delete("lang"); history.replaceState(null, "", location.pathname + (q.toString() ? "?" + q : "")); }
  const reply = (id, obj) => setTimeout(() => window.__native && window.__native(id, JSON.stringify(obj)), 30);
  window.Native = {
    getSettings: () => store.get(KEY) || "{}",
    setSettings: (v) => store.set(KEY, v),
    applySettings() {}, setBrightness() {}, ready() {},
    loadAccount: () => "", saveAccount() {}, clearAccount() {},
    version: () => "web demo",
    open: (url) => { try { window.open(url, "_blank", "noopener"); } catch (e) {} },
    request: (id) => reply(id, { ok: false, error: "offline" }),
    requestPage: (id) => reply(id, { ok: false, error: "offline" }),
  };
  // без демо приложение показывает вход — здесь он не нужен: сразу включаем демо его же кнопкой
  window.addEventListener("load", () => {
    let n = 0;
    const tryDemo = () => { const b = document.querySelector("#clDemo"); if (b) b.click(); else if (++n < 40) setTimeout(tryDemo, 100); };
    try { if (!JSON.parse(store.get(KEY) || "{}").demo) setTimeout(tryDemo, 50); } catch (e) {}
  });
  // сайт может сменить язык без перезагрузки страницы целиком
  window.addEventListener("message", (e) => {
    if (e.origin !== location.origin || !e.data || e.data.type !== "lang" || !["uk", "ru", "en"].includes(e.data.lang)) return;
    let cur = {}; try { cur = JSON.parse(store.get(KEY) || "{}"); } catch (x) {}
    if (cur.lang === e.data.lang) return;
    cur.lang = e.data.lang; store.set(KEY, JSON.stringify(cur)); location.reload();
  });
})();
