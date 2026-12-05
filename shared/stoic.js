// Shared by the web app (src/) and the push server (server/).
// Pure functions, no browser or Node APIs.

export const LANGUAGES = ['it', 'es', 'de'];

/** Italian work names in the sources and their Spanish / German equivalents. */
const SOURCE_NAMES = [
  // [italian, spanish, german]
  ['Marco Aurelio', 'Marco Aurelio', 'Marc Aurel'],
  ['Seneca', 'Séneca', 'Seneca'],
  ['Epitteto', 'Epicteto', 'Epiktet'],
  ['Meditazioni', 'Meditaciones', 'Selbstbetrachtungen'],
  ['Manuale', 'Manual', 'Handbüchlein der Moral'],
  ["Dell'ira", 'Sobre la ira', 'Über den Zorn'],
  ['Della vita felice', 'Sobre la vida feliz', 'Vom glücklichen Leben'],
  ['Della brevità della vita', 'Sobre la brevedad de la vida', 'Von der Kürze des Lebens'],
  ['Della fermezza del saggio', 'Sobre la firmeza del sabio', 'Von der Standhaftigkeit des Weisen'],
  ["Della tranquillità dell'animo", 'Sobre la tranquilidad del ánimo', 'Von der Seelenruhe'],
  ['Della provvidenza', 'Sobre la providencia', 'Von der Vorsehung'],
  ["Dell'ozio", 'Sobre el ocio', 'Von der Muße'],
  ['Della clemenza', 'Sobre la clemencia', 'Über die Milde'],
  ['Consolazione a Elvia', 'Consolación a Helvia', 'Trostschrift an Helvia'],
  ['Consolazione a Marcia', 'Consolación a Marcia', 'Trostschrift an Marcia'],
  ['Consolazione a Polibio', 'Consolación a Polibio', 'Trostschrift an Polybius'],
];

/** Same rule as the iOS app: days since 1 Jan 2026 (local date), modulo the number of texts. */
export function dayIndex({ year, month, day }, count) {
  const days = Math.round((Date.UTC(year, month - 1, day) - Date.UTC(2026, 0, 1)) / 86_400_000);
  return ((days % count) + count) % count;
}

/** Local date of a JS Date in a time zone, e.g. { year: 2026, month: 12, day: 5, hour: 8, minute: 0 }. */
export function partsInZone(date, timeZone) {
  const fmt = new Intl.DateTimeFormat('en-GB', {
    timeZone, year: 'numeric', month: 'numeric', day: 'numeric',
    hour: 'numeric', minute: 'numeric', hourCycle: 'h23',
  });
  const p = Object.fromEntries(fmt.formatToParts(date).map((x) => [x.type, x.value]));
  return { year: +p.year, month: +p.month, day: +p.day, hour: +p.hour, minute: +p.minute };
}

export function textIn(item, lang) {
  return item[lang] || item.it;
}

/** German shows its own explanation; Italian and Spanish show the English one. */
export function meaningIn(item, lang) {
  return lang === 'de' ? item.meaning_de : item.meaning;
}

/** "Séneca · Sobre la ira, libro I, XXI" / "Seneca · Über den Zorn, Buch I, XXI" */
export function sourceIn(item, lang) {
  if (lang === 'it') return item.source;
  const col = lang === 'es' ? 1 : 2;
  let s = item.source;
  for (const row of SOURCE_NAMES) s = s.split(row[0]).join(row[col]);
  if (lang === 'de') s = s.replace(', libro ', ', Buch ');
  return s;
}

export function authorIn(item, lang) {
  return sourceIn(item, lang).split(' · ')[0];
}

/** "trad. Aubrey Stewart, 1889" → German: "nach der Übersetzung von Aubrey Stewart, 1889" */
export function translatorIn(item, lang) {
  if (lang !== 'de') return item.translator;
  return item.translator.replace(/^trad\.\s*/, 'nach der Übersetzung von ');
}

/** First sentence of the text, at most 150 characters, for notifications. */
export function excerpt(item, lang) {
  const text = textIn(item, lang).trim();
  const m = text.match(/^[\s\S]*?[.?!]/);
  let sentence = m ? m[0] : text;
  if (sentence.length > 150) {
    const cut = sentence.slice(0, 150);
    const space = cut.lastIndexOf(' ');
    sentence = (space > 0 ? cut.slice(0, space) : cut) + '…';
  }
  return sentence;
}

export function notificationFor(item, lang) {
  return { title: `Stoico · ${authorIn(item, lang)}`, body: excerpt(item, lang) };
}
