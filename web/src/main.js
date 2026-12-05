import './style.css';
import { LANG } from './i18n.js';
import * as push from './push.js';
import { dayIndex, textIn, germanText, meaningOf, sourceIn, translatorLine } from '../../shared/stoic.js';

// ---------- Settings (was @AppStorage) ----------

const DEFAULTS = {
  language: 'it',
  remindersOn: false,
  reminderTime: '08:00',
};

function readSettings() {
  try {
    return { ...DEFAULTS, ...JSON.parse(localStorage.getItem('stoico.settings')) };
  } catch {
    return { ...DEFAULTS };
  }
}

const settings = readSettings();

function setSetting(key, value) {
  settings[key] = value;
  try {
    localStorage.setItem('stoico.settings', JSON.stringify(settings));
  } catch { /* ignore */ }
}

// ---------- State ----------

let texts = [];
let today = new Date();
let tab = 'home';
let pushStatus = '';

const $ = (sel) => document.querySelector(sel);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const lang = () => settings.language;
const L = () => LANG[lang()];
const ui = () => L().ui;

function todaysText() {
  const idx = dayIndex({ year: today.getFullYear(), month: today.getMonth() + 1, day: today.getDate() }, texts.length);
  return texts[idx];
}

// ---------- Icons (SF Symbols look-alikes) ----------

const ICONS = {
  home: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/></svg>',
  settings: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>',
};

// ---------- Tab bar ----------

/** The vocabulary tab is gone until the new (German) dictionary exists. */
function tabsForLanguage() {
  return ['home', 'settings'];
}

function renderTabbar() {
  if (!tabsForLanguage().includes(tab)) tab = 'home';
  $('#tabbar').innerHTML = tabsForLanguage().map((t) => `
    <button type="button" data-tab="${t}" class="${t === tab ? 'on' : ''}" aria-current="${t === tab ? 'page' : 'false'}">
      ${ICONS[t]}<span>${esc(ui().tabs[t])}</span>
    </button>`).join('');
  for (const view of document.querySelectorAll('.view')) view.hidden = view.dataset.view !== tab;
}

$('#tabbar').addEventListener('click', (e) => {
  const b = e.target.closest('[data-tab]');
  if (!b) return;
  tab = b.dataset.tab;
  render();
  window.scrollTo(0, 0);
});

// ---------- Home ----------

function renderHome() {
  const item = todaysText();
  const l = L();
  const u = ui();
  const code = lang();
  let html = `
    <header>
      <span class="brand">Stoico</span>
      <span class="date">${esc(l.date(today))}</span>
    </header>
    <p class="source">${esc(sourceIn(item, code))}</p>`;

  if (code !== 'de') {
    // Italian / Spanish: modern translation of the German text, then the German text itself.
    html += `
    <section lang="${l.htmlLang}">
      <p class="label">${esc(l.name)}</p>
      <p class="main-text">${esc(textIn(item, code))}</p>
    </section>
    <section class="de-text" lang="de">
      <p class="label">${esc(u.german)}</p>
      <p class="body">${esc(germanText(item))}</p>
    </section>`;
  } else {
    html += `
    <section lang="de">
      <p class="label">${esc(l.name)}</p>
      <p class="main-text">${esc(germanText(item))}</p>
    </section>`;
  }

  const meaning = meaningOf(item);
  if (meaning) {
    html += `
    <section class="de-meaning" lang="de">
      <p class="label">${esc(u.whatHeMeans)}</p>
      <p class="body meaning-text">${esc(meaning)}</p>
    </section>`;
  }

  html += `
    <p class="credit" lang="de">${esc(translatorLine(item, code))}</p>
    <p class="note" lang="de">${esc(u.footer)}</p>`;
  $('#view-home').innerHTML = html;
}

// ---------- Settings ----------

function renderSettings() {
  const u = ui();
  let blocker = '';
  if (!push.supported) blocker = push.needsHomeScreen ? u.iosHint : u.noSupport;
  else if (!push.SERVER) blocker = u.noServer;
  else if (Notification.permission === 'denied') blocker = u.denied;
  const disabled = blocker ? 'disabled' : '';

  $('#view-settings').innerHTML = `
    <h1 class="title">${esc(u.settingsTitle)}</h1>

    <p class="group-label">${esc(u.language)}</p>
    <div class="card"><div class="row">
      <div class="segmented" role="radiogroup" aria-label="${esc(u.language)}">
        ${Object.entries(LANG).map(([code, l]) => `
          <button type="button" role="radio" aria-checked="${code === lang()}" class="${code === lang() ? 'on' : ''}" data-lang="${code}">${esc(l.name)}</button>`).join('')}
      </div>
    </div></div>
    <p class="footnote">${esc(u.languageHint)}</p>

    <p class="group-label">${esc(u.dailyText)}</p>
    <div class="card">
      <label class="row">
        <span class="grow">${esc(u.dailyReminder)}</span>
        <span class="switch"><input type="checkbox" id="reminders" ${settings.remindersOn ? 'checked' : ''} ${disabled}><span></span></span>
      </label>
      ${settings.remindersOn ? `
      <label class="row">
        <span class="grow">${esc(u.time)}</span>
        <input type="time" id="time" value="${esc(settings.reminderTime)}" ${disabled}>
      </label>` : ''}
      <div class="row"><button type="button" class="action" id="test" ${disabled}>${esc(u.sendTest)}</button></div>
    </div>
    ${pushStatus ? `<p class="status">${esc(pushStatus)}</p>` : ''}
    <p class="footnote">${esc(blocker || u.pushInfo)}</p>
    ${blocker === u.iosHint ? '' : `<p class="footnote">${esc(u.iosHint)}</p>`}
  `;
}

function pushError(err) {
  const u = ui();
  if (err.message === 'denied') return u.denied;
  if (err.message === 'unsupported') return u.noSupport;
  if (err.message === 'noserver') return u.noServer;
  return u.failed(err.message);
}

const pushOptions = () => ({ time: settings.reminderTime, lang: lang(), enabled: settings.remindersOn });

async function syncPush() {
  try {
    await push.sync(pushOptions());
  } catch (err) {
    pushStatus = pushError(err);
    if (tab === 'settings') renderSettings();
  }
}

$('#view-settings').addEventListener('click', async (e) => {
  const langBtn = e.target.closest('[data-lang]');
  if (langBtn && langBtn.dataset.lang !== lang()) {
    setSetting('language', langBtn.dataset.lang);
    render();
    // Notifications contain the text, so tell the server the new language.
    syncPush();
    return;
  }
  if (e.target.closest('#test')) {
    pushStatus = '';
    try {
      await push.sendTest(pushOptions());
      pushStatus = ui().testSent;
    } catch (err) {
      pushStatus = pushError(err);
    }
    renderSettings();
  }
});

$('#view-settings').addEventListener('change', async (e) => {
  if (e.target.id === 'reminders') {
    const on = e.target.checked;
    setSetting('remindersOn', on);
    pushStatus = '';
    try {
      if (on) await push.enable(pushOptions());
      else await push.sync(pushOptions());
    } catch (err) {
      setSetting('remindersOn', false);
      pushStatus = pushError(err);
    }
    renderSettings();
  }
  if (e.target.id === 'time' && e.target.value) {
    setSetting('reminderTime', e.target.value);
    syncPush();
  }
});

// ---------- App ----------

function render() {
  document.documentElement.lang = L().htmlLang;
  renderTabbar();
  if (tab === 'home') renderHome();
  if (tab === 'settings') renderSettings();
}

// New day when the app comes back to the front (like scenePhase == .active).
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') return;
  const now = new Date();
  if (now.toDateString() !== today.toDateString()) {
    today = now;
    render();
  }
  if (settings.remindersOn) syncPush();
});

async function start() {
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => {});
  }
  texts = await fetch(`${import.meta.env.BASE_URL}data/texts.json`).then((r) => r.json());
  texts.sort((a, b) => a.day - b.day);
  render();
  if (settings.remindersOn) syncPush();
}

start();
