"use strict";
// Языки интерфейса: украинский (по умолчанию), русский, английский.
// Строки добавляются модулями через I18N.add({uk: {...}, ru: {...}, en: {...}}); текст берётся через t("ключ", {имя: значение}).
(function () {
  const dict = { uk: {}, ru: {}, en: {} };
  const LOCALES = { uk: "uk-UA", ru: "ru-RU", en: "en-GB" };
  let lang = "uk";
  try {
    const saved = JSON.parse((window.Native ? window.Native.getSettings() : localStorage.getItem("settings")) || "{}");
    if (dict[saved.lang]) lang = saved.lang;
  } catch (e) { /* остаётся язык по умолчанию */ }
  const param = new URLSearchParams(location.search).get("lang");   // ?lang=en — для проверки
  if (dict[param]) lang = param;

  function t(key, vars) {
    let s = dict[lang][key];
    if (s === undefined) s = dict.en[key] !== undefined ? dict.en[key] : key;
    if (vars) s = s.replace(/\{(\w+)\}/g, (m, k) => (vars[k] !== undefined ? vars[k] : m));
    return s;
  }
  // Число с существительным: в словаре формы через «|» — uk и ru: «1|2–4|5+», en: «1|много».
  function plural(n, key) {
    const forms = t(key).split("|"), a = Math.abs(n) % 100, b = a % 10;
    let i;
    if (lang === "en") i = Math.abs(n) === 1 ? 0 : 1;
    else i = a > 10 && a < 20 ? 2 : b === 1 ? 0 : b >= 2 && b <= 4 ? 1 : 2;
    return `${n} ${forms[Math.min(i, forms.length - 1)]}`;
  }
  // Проставить тексты элементам с data-i18n (текст), data-i18n-html, data-i18n-title, data-i18n-placeholder
  function apply(root) {
    const r = root || document;
    r.querySelectorAll("[data-i18n]").forEach((el) => { el.textContent = t(el.dataset.i18n); });
    r.querySelectorAll("[data-i18n-html]").forEach((el) => { el.innerHTML = t(el.dataset.i18nHtml); });
    r.querySelectorAll("[data-i18n-title]").forEach((el) => { el.title = t(el.dataset.i18nTitle); });
    r.querySelectorAll("[data-i18n-placeholder]").forEach((el) => { el.placeholder = t(el.dataset.i18nPlaceholder); });
  }
  window.I18N = {
    get lang() { return lang; },
    get locale() { return LOCALES[lang]; },
    langs: [["uk", "Українська"], ["ru", "Русский"], ["en", "English"]],
    add(d) { for (const k of Object.keys(dict)) Object.assign(dict[k], d[k] || {}); },
    t, plural, apply,
  };
  window.t = t;
  document.documentElement.lang = lang;
})();
