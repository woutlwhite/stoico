# Stoico – Web-App

Ein stoischer Text pro Tag (Italienisch, Spanisch, Deutsch) als Web-App mit täglicher Push-Benachrichtigung.

```
web/      Web-App (Vite, Vanilla JS, keine npm-Pakete) → GitHub Pages
push/     Push-Backend (PHP + Cronjob) → Hetzner-Webhosting
shared/   Gemeinsamer Code (Tagesindex, Quellen, Benachrichtigungstext)
(Das iOS-Projekt liegt im Branch `ios`.)
```

## 1. Web-App über GitHub Pages

1. Repo muss **öffentlich** sein (Pages für private Repos braucht GitHub Pro).
2. GitHub → Repo → **Settings → Pages → Source: GitHub Actions**.
3. Die Adresse des Push-Backends steht in `web/src/push.js` (`https://tasks.blosshaxat.at/stoico-push/index.php` – mit `index.php`, weil die Umleitungen der Tasks-App sonst greifen); optional überschreibbar mit der GitHub-Variable `PUSH_SERVER_URL`.
4. Pushen. Der Workflow `.github/workflows/pages.yml` baut mit `npx vite build` und veröffentlicht auf
   `https://woutlwhite.github.io/stoico/`.

Lokal muss nichts installiert werden. Wer lokal testen will: `cd web && npx vite`.

## 2. Push-Backend auf dem Hetzner-Webhosting (PHP + Cronjob)

Der Ordner `push/` ist reines PHP (≥ 8.1, nur `openssl` und `curl`, kein Composer). Keine eigene Domain nötig – eine vorhandene Domain mit HTTPS reicht.

1. `push/` per FTP/SFTP hochladen, z. B. nach `public_html/stoico-push/` → URL `https://DEINE-DOMAIN.at/stoico-push`.
2. `config.example.php` als `config.php` kopieren und anpassen (E-Mail für `vapid_subject`; `data_dir` am besten **außerhalb** von `public_html`, z. B. `/usr/home/USER/stoico-data`).
3. Test im Browser: `https://DEINE-DOMAIN.at/stoico-push/health` → `{"ok":true,...}`
4. Cronjob in der konsoleH anlegen (alle 5 Minuten; `@hourly` geht auch, dann kommt die Erinnerung bis zu 1 h später):
   `*/5 * * * * /usr/bin/php84 /usr/home/USER/public_html/stoico-push/cron.php`
5. Liegt das Backend woanders: Adresse in `web/src/push.js` anpassen (oder GitHub-Variable `PUSH_SERVER_URL` setzen).

Beim ersten Aufruf entsteht der VAPID-Schlüssel `vapid.pem` im Datenordner – **sichern**, sonst müssen sich alle neu anmelden.
Die Texte holt das Backend selbst von GitHub Pages (`texts_url`, alle 6 h neu) – bei neuen Texten muss am Server nichts geändert werden.

### API
| Methode | Pfad | Zweck |
|---|---|---|
| GET | `/vapid-public-key` | öffentlicher Schlüssel für den Browser |
| POST | `/subscribe` | `{subscription, time: "08:00", timeZone, lang, enabled}` |
| POST | `/unsubscribe` | `{endpoint}` |
| POST | `/test` | `{endpoint, lang}` → sofort senden |
| GET | `/health` | Status |

`cron.php` schickt jedem, dessen Uhrzeit in seiner Zeitzone heute erreicht ist (höchstens 3 h verspätet), einmal den Text des Tages (gleiche Regel wie die App: Tage seit 1.1.2026 modulo Anzahl Texte).

## iPhone
Push funktioniert ab iOS 16.4 nur, wenn die Seite über **Teilen → Zum Home-Bildschirm** installiert und von dort geöffnet wird.

## Deutsch
Grundlage sind gemeinfreie deutsche Übersetzungen: Marc Aurel (F. C. Schneider), Epiktet (Carl Hilty), Seneca (Forbiger/Schmidt, 1909). Bei *Deutsch* zeigt die App den deutschen Text und die Erklärung („Was er meint“). Bei *Italiano* und *Español* steht oben eine moderne Übertragung aus dem Deutschen, darunter der deutsche Text und die deutsche Erklärung. Kein Englisch. Daten: `web/public/data/texts.json` (Felder `author`, `work`, `ref`, `de`, `it`, `es`, `meaning_de`). Wörterbuch Italienisch/Spanisch → Deutsch: `dict_it.json`, `dict_es.json` (Form → [Grundform,] Bedeutung); Wort antippen, „Merken“ legt es im Vokabelheft ab.
