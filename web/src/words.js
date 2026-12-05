// Word lookup (Italian / Spanish → German) and the saved vocabulary (localStorage).
// Dictionary format: { form: [German] } or { form: [baseForm, German] }.

const dictionaries = {};

export async function loadDictionary(lang) {
  if (lang !== 'it' && lang !== 'es') return null;
  if (!dictionaries[lang]) {
    dictionaries[lang] = fetch(`${import.meta.env.BASE_URL}data/dict_${lang}.json`)
      .then((r) => r.json())
      .catch(() => ({}));
  }
  return dictionaries[lang];
}

/** Splits "lassen, verlassen; aufgeben" on commas and semicolons outside parentheses. */
function splitMeanings(text) {
  const parts = [];
  let current = '';
  let depth = 0;
  for (const ch of text) {
    if (ch === '(') depth++;
    if (ch === ')') depth = Math.max(0, depth - 1);
    if ((ch === ',' || ch === ';') && depth === 0) {
      parts.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  parts.push(current.trim());
  return parts.filter(Boolean);
}

/** → { lemma: base form or null, meanings: [German] } or null if unknown. */
export async function lookup(word, lang) {
  const dict = await loadDictionary(lang);
  if (!dict) return null;
  const values = dict[word.toLowerCase()];
  if (!values) return null;
  return {
    lemma: values.length > 1 ? values[0] : null,
    meanings: splitMeanings(values[values.length - 1]),
  };
}

// ---------- Vocabulary ----------
// New key: the old list (English meanings) is not carried over.

const KEY = 'stoico.vocabulary.de';

export function allWords() {
  try {
    return JSON.parse(localStorage.getItem(KEY)) || [];
  } catch {
    return [];
  }
}

function store(words) {
  try {
    localStorage.setItem(KEY, JSON.stringify(words));
  } catch { /* storage full or blocked */ }
}

/** Words of one language, newest first. */
export function wordsFor(lang) {
  return allWords().filter((w) => w.lang === lang).sort((a, b) => b.dateAdded - a.dateAdded);
}

export function isSaved(word, lang) {
  const w = word.toLowerCase();
  return allWords().some((x) => x.word === w && x.lang === lang);
}

export function saveWord(word, lang, entry) {
  const w = word.toLowerCase();
  const words = allWords().filter((x) => !(x.word === w && x.lang === lang));
  words.push({ word: w, lang, lemma: entry.lemma, meanings: entry.meanings, dateAdded: Date.now() });
  store(words);
}

export function removeWord(word, lang) {
  const w = word.toLowerCase();
  store(allWords().filter((x) => !(x.word === w && x.lang === lang)));
}
