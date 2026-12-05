// Interface texts. The interface is German for every language; only the daily text
// (and the date) follow the chosen language. No English anywhere.

const ui = {
  tabs: { home: 'Start', vocab: 'Vokabeln', settings: 'Einstellungen' },
  tapHint: 'Wort antippen für die Übersetzung',
  noTranslation: 'Keine Übersetzung gefunden.',
  save: 'Merken',
  saved: 'Gemerkt',
  close: 'Schließen',
  vocabTitle: 'Vokabelheft',
  vocabEmpty: 'Noch keine Wörter',
  vocabEmptyHint: 'Tippe im Text des Tages auf ein Wort und wähle „Merken“.',
  remove: 'Entfernen',
  german: 'Deutsch',
  whatHeMeans: 'Was er meint',
  settingsTitle: 'Einstellungen',
  language: 'Sprache',
  languageHint: 'Italienisch und Spanisch zeigen den Text in der gewählten Sprache, darunter den deutschen Text und die Erklärung.',
  dailyText: 'Text des Tages',
  dailyReminder: 'Tägliche Erinnerung',
  time: 'Uhrzeit',
  sendTest: 'Test-Benachrichtigung senden',
  testSent: 'Test-Benachrichtigung gesendet.',
  pushInfo: 'Die Erinnerung kommt vom Stoico-Push-Server zur gewählten Uhrzeit, mit dem Text des Tages in der eingestellten Sprache.',
  iosHint: 'Am iPhone funktionieren Benachrichtigungen erst, wenn Stoico zum Home-Bildschirm hinzugefügt (Teilen → Zum Home-Bildschirm) und von dort geöffnet wird.',
  noSupport: 'Dieser Browser unterstützt keine Push-Benachrichtigungen.',
  noServer: 'Für diesen Build ist kein Push-Server eingestellt (VITE_PUSH_SERVER).',
  denied: 'Benachrichtigungen sind blockiert. Bitte in den Browser- bzw. Systemeinstellungen erlauben.',
  failed: (msg) => `Push-Server nicht erreichbar: ${msg}`,
  footer: 'Ein Text pro Tag · gemeinfreie deutsche Übersetzungen',
};

const capitalize = (s) => s.charAt(0).toUpperCase() + s.slice(1);

/** Per language: name, date format and the (German) interface strings. */
export const LANG = {
  it: {
    name: 'Italiano',
    htmlLang: 'it',
    // "Sabato 5 Dicembre"
    date: (d) => d.toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long' })
      .replace(/(^|\s)\p{L}/gu, (c) => c.toUpperCase()),
    ui,
  },
  es: {
    name: 'Español',
    htmlLang: 'es',
    // "Sábado, 5 de diciembre"
    date: (d) => capitalize(d.toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' })),
    ui,
  },
  de: {
    name: 'Deutsch',
    htmlLang: 'de',
    // "Samstag, 5. Dezember"
    date: (d) => d.toLocaleDateString('de-AT', { weekday: 'long', day: 'numeric', month: 'long' }),
    ui,
  },
};
