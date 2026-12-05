import './style.css';
import { LANG } from './i18n.js';
import { lookup, loadDictionary, wordsFor, isSaved, saveWord, removeWord } from './words.js';
import * as push from './push.js';
import { dayIndex, textIn, meaningIn, sourceIn, translatorIn } from '../../shared/stoic.js';

// ---------- Settings (was @AppStorage) ----------

const DEFAULTS = {
  language: 'it',
  showEnglish: true,
  showOriginal: false,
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
let selected = null; // { index, word }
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
  vocab: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M5 4a1 1 0 0 1 1-1h12v16H6.5A1.5 1.5 0 0 0 5 20.5z"/><path d="M5 20.5A1.5 1.5 0 0 0 6.5 22H18v-3"/><path d="M9.5 13 12 7l2.5 6M10.3 11h3.4"/></svg>',
  settings: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>',
  bookmark: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" style="vertical-align:-2px"><path d="M6 3h12v18l-6-4.5L6 21z"/></svg>',
  bookmarkFill: '<svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor" stroke="currentColor" stroke-width="2" stroke-linejoin="round" style="vertical-align:-2px"><path d="M6 3h12v18l-6-4.5L6 21z"/></svg>',
};

// ---------- Tab bar ----------

/** German has no vocabulary tab: the dictionary only gives English meanings. */
function tabsForLanguage() {
  return lang() === 'de' ? ['home', 'settings'] : ['home', 'vocab', 'settings'];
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
  closeSheet();
  render();
  window.scrollTo(0, 0);
});

// ---------- Home ----------

function wordSpans(text) {
  let i = 0;
  return esc(text).replace(/\p{L}+/gu, (w) => {
    const idx = i++;
    return `<span class="w${selected?.index === idx ? ' sel' : ''}" data-i="${idx}">${w}</span>`;
  });
}

function renderHome() {
  const item = todaysText();
  const l = L();
  const u = ui();
  const isGerman = lang() === 'de';
  let html = `
    <header>
      <span class="brand">Stoico</span>
      <span class="date">${esc(l.date(today))}</span>
    </header>
    <p class="source">${esc(sourceIn(item, lang()))} — ${esc(translatorIn(item, lang()))}</p>
    <section lang="${l.htmlLang}">
      <p class="label">${esc(l.name)}</p>
      <p class="main-text${isGerman ? '' : ' tappable'}" id="main-text">${isGerman ? esc(textIn(item, 'de')) : wordSpans(textIn(item, lang()))}</p>
    </section>`;

  if (isGerman) {
    // German: only the German text and the German explanation. No English anywhere.
    const meaning = meaningIn(item, 'de');
    if (meaning) {
      html += `
      <section class="de-meaning" lang="de">
        <p class="label">${esc(u.whatHeMeans)}</p>
        <p class="main-text" style="font-size:1.08rem">${esc(meaning)}</p>
      </section>`;
    }
  } else {
    html += `
    <div class="toggle-row">
      <button type="button" class="pill" id="toggle-en" aria-expanded="${settings.showEnglish}">
        ${esc(settings.showEnglish ? l.hideEnglish : l.showEnglish)}
      </button>
    </div>`;
    if (settings.showEnglish) {
      const orig = settings.showOriginal;
      const meaning = meaningIn(item, lang());
      html += `
      <section class="en" lang="en">
        <p class="label">${esc(orig ? u.englishOriginal : u.english)}</p>
        <p class="body">${esc(orig ? item.original : item.en)}</p>
        <button type="button" class="linkbtn" id="toggle-orig">${esc(orig ? u.showModern : u.showOriginal)}</button>
        <p class="caption">${esc(orig ? u.originalCaption(item.translator.replace(/^trad\.\s*/, '')) : u.modernCaption)}</p>
        ${meaning ? `<div class="meaning"><p class="label">${esc(u.whatHeMeans)}</p><p class="body">${esc(meaning)}</p></div>` : ''}
      </section>`;
    }
  }

  html += `<p class="note">${esc(l.footer)}</p>`;
  $('#view-home').innerHTML = html;
}

$('#view-home').addEventListener('click', (e) => {
  if (e.target.closest('#toggle-en')) {
    setSetting('showEnglish', !settings.showEnglish);
    renderHome();
    return;
  }
  if (e.target.closest('#toggle-orig')) {
    setSetting('showOriginal', !settings.showOriginal);
    renderHome();
    return;
  }
  const w = e.target.closest('.tappable .w');
  if (w) {
    selected = { index: +w.dataset.i, word: w.textContent };
    for (const el of document.querySelectorAll('.w.sel')) el.classList.remove('sel');
    w.classList.add('sel');
    openSheet();
  }
});

// ---------- Word sheet ----------

async function openSheet() {
  const sel = selected;
  const sheet = $('#sheet');
  const entry = await lookup(sel.word, lang());
  if (sel !== selected) return; // another word was tapped meanwhile
  const u = ui();
  const saved = isSaved(sel.word, lang());
  const list = (arr) => `<ul class="meanings">${arr.map((m) => `<li>${esc(m)}</li>`).join('')}</ul>`;
  sheet.innerHTML = `
    <div class="sheet-inner">
      <div class="sheet-head">
        <span class="sheet-word">${esc(sel.word)}</span>
        ${entry?.lemma && !entry.infinitive ? `<span class="sheet-lemma">→ ${esc(entry.lemma)}</span>` : ''}
        <span class="spacer"></span>
        ${entry ? `<button type="button" class="sheet-btn" id="save-word">${saved ? ICONS.bookmarkFill : ICONS.bookmark} ${esc(saved ? u.saved : u.save)}</button>` : ''}
        <button type="button" class="sheet-btn" id="close-sheet" aria-label="${esc(u.close)}">✕</button>
      </div>
      ${entry ? list(entry.meanings) : `<p class="empty">${esc(u.noTranslation)}</p>`}
      ${entry?.infinitive ? `<p class="label">${esc(u.infinitive)}</p><div class="sheet-inf">${esc(entry.infinitive)}</div>${list(entry.infinitiveMeanings)}` : ''}
    </div>`;
  sheet.hidden = false;
  document.body.classList.add('sheet-open');
  sheet._entry = entry;
}

function closeSheet() {
  selected = null;
  $('#sheet').hidden = true;
  document.body.classList.remove('sheet-open');
  for (const el of document.querySelectorAll('.w.sel')) el.classList.remove('sel');
}

$('#sheet').addEventListener('click', (e) => {
  if (e.target.closest('#close-sheet')) return closeSheet();
  if (e.target.closest('#save-word') && selected) {
    if (isSaved(selected.word, lang())) removeWord(selected.word, lang());
    else saveWord(selected.word, lang(), $('#sheet')._entry);
    navigator.vibrate?.(10);
    openSheet();
  }
});

// ---------- Vocabulary ----------

function renderVocab() {
  const u = ui();
  const words = wordsFor(lang());
  let html = `<h1 class="title">${esc(u.vocabTitle)}</h1>`;
  if (!words.length) {
    html += `<div class="placeholder"><strong>${esc(u.vocabEmpty)}</strong>${esc(u.vocabEmptyHint)}</div>`;
  } else {
    html += `<div class="card">${words.map((w) => `
      <div class="row vocab">
        <div class="grow">
          <div class="vocab-word">${esc(w.word)}</div>
          <div class="vocab-mean">${esc(w.meanings.join(', '))}</div>
          ${w.infinitive ? `<div class="vocab-inf"><i>${esc(w.infinitive)}</i>${w.infinitiveMeanings.length ? ' — ' + esc(w.infinitiveMeanings.join(', ')) : ''}</div>` : ''}
        </div>
        <button type="button" class="del" data-del="${esc(w.word)}" aria-label="${esc(u.remove)} ${esc(w.word)}">✕</button>
      </div>`).join('')}</div>`;
  }
  $('#view-vocab').innerHTML = html;
}

$('#view-vocab').addEventListener('click', (e) => {
  const b = e.target.closest('[data-del]');
  if (!b) return;
  removeWord(b.dataset.del, lang());
  renderVocab();
});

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
    closeSheet();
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
  if (tab === 'vocab') renderVocab();
  if (tab === 'settings') renderSettings();
}

// New day when the app comes back to the front (like scenePhase == .active).
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') return;
  const now = new Date();
  if (now.toDateString() !== today.toDateString()) {
    today = now;
    closeSheet();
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
  loadDictionary(lang());
  if (settings.remindersOn) syncPush();
}

start();
