# Stoico – Web-App

Ein stoischer Text pro Tag (Italienisch, Spanisch, Deutsch) als Web-App mit täglicher Push-Benachrichtigung.

```
web/      Web-App (Vite, Vanilla JS, keine npm-Pakete) → GitHub Pages
server/   Push-Server (Node, keine npm-Pakete) → Hetzner
shared/   Gemeinsamer Code (Tagesindex, Quellen, Benachrichtigungstext)
(Das iOS-Projekt liegt im Branch `ios`.)
```

## 1. Web-App über GitHub Pages

1. Repo muss **öffentlich** sein (Pages für private Repos braucht GitHub Pro).
2. GitHub → Repo → **Settings → Pages → Source: GitHub Actions**.
3. GitHub → **Settings → Secrets and variables → Actions → Variables** → `PUSH_SERVER_URL` = `https://push.DEINE-DOMAIN.at`
4. Pushen. Der Workflow `.github/workflows/pages.yml` baut mit `npx vite build` und veröffentlicht auf
   `https://woutlwhite.github.io/stoico/`.

Lokal muss nichts installiert werden. Wer lokal testen will: `cd web && npx vite`.

## 2. Push-Server auf Hetzner

Voraussetzung: kleiner Hetzner-Server (CX22 reicht), Ubuntu, eine Subdomain (z. B. `push.deine-domain.at`) mit A-Record auf die Server-IP.

```bash
# Node 22 + Caddy
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo bash -
sudo apt install -y nodejs caddy git

# Code holen
sudo useradd -r -s /usr/sbin/nologin stoico
sudo git clone https://github.com/woutlwhite/stoico.git /opt/stoico
sudo mkdir -p /opt/stoico/server/data && sudo chown -R stoico /opt/stoico/server/data

# Dienst (vorher VAPID_SUBJECT auf deine E-Mail setzen)
sudo cp /opt/stoico/server/stoico-push.service /etc/systemd/system/
sudo systemctl enable --now stoico-push

# HTTPS (Domain in der Datei anpassen)
sudo cp /opt/stoico/server/Caddyfile /etc/caddy/Caddyfile
sudo systemctl reload caddy

curl https://push.DEINE-DOMAIN.at/health
```

Beim ersten Start erzeugt der Server VAPID-Schlüssel in `server/data/vapid.json` – **diese Datei sichern**, sonst müssen sich alle neu anmelden.
Updates (z. B. neue Texte): `cd /opt/stoico && sudo git pull && sudo systemctl restart stoico-push`.

### API
| Methode | Pfad | Zweck |
|---|---|---|
| GET | `/vapid-public-key` | öffentlicher Schlüssel für den Browser |
| POST | `/subscribe` | `{subscription, time: "08:00", timeZone, lang, enabled}` |
| POST | `/unsubscribe` | `{endpoint}` |
| POST | `/test` | `{endpoint, lang}` → sofort senden |
| GET | `/health` | Status |

Der Server prüft alle 30 s, wem in seiner Zeitzone die gewählte Uhrzeit erreicht ist, und schickt den Text des Tages (gleiche Regel wie die App: Tage seit 1.1.2026 modulo Anzahl Texte).

## iPhone
Push funktioniert ab iOS 16.4 nur, wenn die Seite über **Teilen → Zum Home-Bildschirm** installiert und von dort geöffnet wird.

## Deutsch
Grundlage sind gemeinfreie deutsche Übersetzungen: Marc Aurel (F. C. Schneider), Epiktet (Carl Hilty), Seneca (Forbiger/Schmidt, 1909). Bei *Deutsch* zeigt die App den deutschen Text und die Erklärung („Was er meint“). Bei *Italiano* und *Español* steht oben eine moderne Übertragung aus dem Deutschen, darunter der deutsche Text und die deutsche Erklärung. Kein Englisch. Daten: `web/public/data/texts.json` (Felder `author`, `work`, `ref`, `de`, `it`, `es`, `meaning_de`). Das Wörterbuch (Wort antippen, Vokabeln) ist vorerst entfernt und wird neu aufgebaut.
