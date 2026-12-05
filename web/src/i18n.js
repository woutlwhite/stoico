// Texts of the interface. Italian and Spanish keep the English interface of the iOS app
// (only the home screen is in the language). German is German throughout and never shows English.

const english = {
  tabs: { home: 'Home', vocab: 'Vocabulary', settings: 'Settings' },
  english: 'English',
  englishOriginal: 'English · original wording',
  showOriginal: 'Show original wording',
  showModern: 'Show modern English',
  originalCaption: (tr) => `Public-domain translation, ${tr}.`,
  modernCaption: 'Modern English rewrite of the public-domain text.',
  whatHeMeans: 'What he means',
  infinitive: 'Infinitive',
  noTranslation: 'No translation found.',
  save: 'Save',
  saved: 'Saved',
  close: 'Close',
  vocabTitle: 'Vocabulary',
  vocabEmpty: 'No words yet',
  vocabEmptyHint: 'Tap a word in the daily text and choose Save.',
  remove: 'Remove',
  settingsTitle: 'Settings',
  language: 'Language',
  dailyText: 'Daily text',
  dailyReminder: 'Daily reminder',
  time: 'Time',
  sendTest: 'Send a test notification',
  testSent: 'Test notification sent.',
  pushInfo: 'The reminder is sent by the Stoico push server at the time you choose, with the day’s text in the selected language.',
  iosHint: 'On iPhone, notifications only work after adding Stoico to the Home Screen (Share → Add to Home Screen) and opening it from there.',
  noSupport: 'This browser does not support push notifications.',
  noServer: 'No push server configured for this build (VITE_PUSH_SERVER).',
  denied: 'Notifications are blocked. Allow them in the browser or system settings.',
  failed: (msg) => `Could not reach the push server: ${msg}`,
};

const german = {
  tabs: { home: 'Start', vocab: 'Vokabeln', settings: 'Einstellungen' },
  whatHeMeans: 'Was er meint',
  settingsTitle: 'Einstellungen',
  language: 'Sprache',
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
};

/** Per language: name, home screen texts and the interface strings. */
export const LANG = {
  it: {
    name: 'Italiano',
    htmlLang: 'it',
    showEnglish: 'Mostra inglese',
    hideEnglish: 'Nascondi inglese',
    footer: 'Un testo al giorno · testi in pubblico dominio',
    // "Sabato 5 Dicembre" (capitalized like the original web app)
    date: (d) => d.toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long' })
      .replace(/(^|\s)\p{L}/gu, (c) => c.toUpperCase()),
    ui: english,
  },
  es: {
    name: 'Español',
    htmlLang: 'es',
    showEnglish: 'Mostrar inglés',
    hideEnglish: 'Ocultar inglés',
    footer: 'Un texto al día · textos de dominio público',
    // "Sábado, 5 de diciembre"
    date: (d) => {
      const s = d.toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' });
      return s.charAt(0).toUpperCase() + s.slice(1);
    },
    ui: english,
  },
  de: {
    name: 'Deutsch',
    htmlLang: 'de',
    footer: 'Ein Text pro Tag · gemeinfreie Texte',
    // "Samstag, 5. Dezember"
    date: (d) => d.toLocaleDateString('de-AT', { weekday: 'long', day: 'numeric', month: 'long' }),
    ui: german,
  },
};
