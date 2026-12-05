// Word lookup (port of WordLookup.swift) and the saved vocabulary (was SwiftData, now localStorage).

const dictionaries = {};

/** Base forms with an infinitive ending that are not verbs. */
const NON_VERBS = new Set([
  'cenere', 'genere', 'affare', 'familiare', 'particolare', 'volgare',
  'azar', 'familiar', 'lugar', 'mujer', 'particular', 'vulgar',
]);

const INFINITIVE = {
  it: /^.+(are|ere|ire|rre)(si)?$/u,
  es: /^.+(ar|er|ir|ír)(se)?$/u,
};

export async function loadDictionary(lang) {
  if (lang !== 'it' && lang !== 'es') return null;
  if (!dictionaries[lang]) {
    dictionaries[lang] = fetch(`${import.meta.env.BASE_URL}data/dict_${lang}.json`)
      .then((r) => r.json())
      .catch(() => ({}));
  }
  return dictionaries[lang];
}

/** Splits "to live, to dwell (in a place)" on commas and semicolons outside parentheses. */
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

export async function lookup(word, lang) {
  const dict = await loadDictionary(lang);
  if (!dict) return null;
  const values = dict[word.toLowerCase()];
  if (!values) return null;
  const lemma = values.length > 1 ? values[0] : null;
  const entry = { lemma, meanings: splitMeanings(values[values.length - 1]), infinitive: null, infinitiveMeanings: [] };
  if (lemma && !NON_VERBS.has(lemma) && INFINITIVE[lang].test(lemma)) {
    entry.infinitive = lemma;
    const inf = dict[lemma];
    entry.infinitiveMeanings = inf ? splitMeanings(inf[inf.length - 1]) : [];
  }
  return entry;
}

// ---------- Vocabulary ----------

const KEY = 'stoico.vocabulary';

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
  words.push({
    word: w,
    lang,
    meanings: entry.meanings,
    infinitive: entry.infinitive,
    infinitiveMeanings: entry.infinitiveMeanings,
    dateAdded: Date.now(),
  });
  store(words);
}

export function removeWord(word, lang) {
  const w = word.toLowerCase();
  store(allWords().filter((x) => !(x.word === w && x.lang === lang)));
}
