// Used by the web app (src/). push/lib.php mirrors dayIndex and the notification text in PHP.
// Pure functions, no browser or Node APIs.

export const LANGUAGES = ['it', 'es', 'de'];

const AUTHORS = {
  marcus: { it: 'Marco Aurelio', es: 'Marco Aurelio', de: 'Marc Aurel' },
  epictetus: { it: 'Epitteto', es: 'Epicteto', de: 'Epiktet' },
  seneca: { it: 'Seneca', es: 'Séneca', de: 'Seneca' },
};

const WORKS = {
  meditations: { it: 'Pensieri', es: 'Meditaciones', de: 'Selbstbetrachtungen' },
  manual: { it: 'Manuale', es: 'Manual', de: 'Handbüchlein der Moral' },
  letters: { it: 'Lettere a Lucilio', es: 'Cartas a Lucilio', de: 'Briefe an Lucilius' },
  vita: { it: 'La vita felice', es: 'Sobre la vida feliz', de: 'Vom glücklichen Leben' },
  brev: { it: 'La brevità della vita', es: 'Sobre la brevedad de la vida', de: 'Von der Kürze des Lebens' },
  tranq: { it: "La tranquillità dell'animo", es: 'Sobre la tranquilidad del ánimo', de: 'Von der Gemütsruhe' },
  marcia: { it: 'Consolazione a Marcia', es: 'Consolación a Marcia', de: 'Trostschrift an Marcia' },
  helvia: { it: 'Consolazione alla madre Elvia', es: 'Consolación a su madre Helvia', de: 'Trostschrift an seine Mutter Helvia' },
};

/** Public-domain German translations the texts are taken from. */
const TRANSLATORS = {
  marcus: 'F. C. Schneider (hrsg. von A. von Gleichen-Rußwurm)',
  epictetus: 'Carl Hilty',
  seneca: 'Albert Forbiger (1867), bearb. von Heinrich Schmidt (1909)',
};

const CHAPTER = { it: 'cap.', es: 'cap.', de: 'Kap.' };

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

/** The text in the chosen language (German is the base text). */
export function textIn(item, lang) {
  return item[lang] || item.de;
}

/** The German base text. */
export function germanText(item) {
  return item.de;
}

/** "What he means" – always in German. */
export function meaningOf(item) {
  return item.meaning_de;
}

export function authorIn(item, lang) {
  return AUTHORS[item.author]?.[lang] ?? item.author;
}

export function workIn(item, lang) {
  return WORKS[item.work]?.[lang] ?? item.work;
}

/** "Seneca · Von der Kürze des Lebens, Kap. 8" */
export function sourceIn(item, lang) {
  let s = `${authorIn(item, lang)} · ${workIn(item, lang)}`;
  if (item.ref) {
    s += item.author === 'marcus' ? ` ${item.ref}` : `, ${CHAPTER[lang]} ${item.ref}`;
  }
  return s;
}

/** Credit line, in German (the UI is German throughout). */
export function translatorLine(item, lang) {
  const t = TRANSLATORS[item.author];
  if (lang === 'de') return `Übersetzung: ${t}`;
  const name = lang === 'it' ? 'Italienisch' : 'Spanisch';
  return `Deutsch: ${t} · ${name} aus dem Deutschen übertragen`;
}

/** First sentence of the text, at most 150 characters, for notifications. */
export function excerpt(item, lang) {
  const text = textIn(item, lang).trim();
  const m = text.match(/^[\s\S]*?[.?!](?=\s|$)/);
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
