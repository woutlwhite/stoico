// Stoico push server: stores Web Push subscriptions and sends the daily text
// at each subscriber's chosen time in their own time zone.
// Node 20+, no npm packages. Run behind Caddy (or another HTTPS proxy).
//
//   PORT=8787 ALLOWED_ORIGIN=https://woutlwhite.github.io VAPID_SUBJECT=mailto:you@example.com node server.js

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadVapidKeys, sendPush } from './webpush.js';
import { LANGUAGES, dayIndex, partsInZone, notificationFor } from '../shared/stoic.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 8787);
const HOST = process.env.HOST || '127.0.0.1';
const DATA_DIR = path.resolve(here, process.env.DATA_DIR || 'data');
const TEXTS_FILE = path.resolve(here, process.env.TEXTS_FILE || '../web/public/data/texts.json');
const ALLOWED_ORIGINS = (process.env.ALLOWED_ORIGIN || '*').split(',').map((s) => s.trim());
const SUBJECT = process.env.VAPID_SUBJECT || 'mailto:admin@example.com';
const MAX_SUBSCRIPTIONS = 10_000;

fs.mkdirSync(DATA_DIR, { recursive: true });
const SUBS_FILE = path.join(DATA_DIR, 'subscriptions.json');
const vapid = loadVapidKeys(path.join(DATA_DIR, 'vapid.json'));

// ---------- Texts (re-read when the file changes, e.g. after git pull) ----------

let texts = [];
let textsMtime = 0;
function getTexts() {
  const m = fs.statSync(TEXTS_FILE).mtimeMs;
  if (m !== textsMtime) {
    texts = JSON.parse(fs.readFileSync(TEXTS_FILE, 'utf8')).sort((a, b) => a.day - b.day);
    textsMtime = m;
    console.log(`Loaded ${texts.length} texts`);
  }
  return texts;
}

function messageFor(date, lang) {
  const all = getTexts();
  const item = all[dayIndex(date, all.length)];
  return { ...notificationFor(item, lang), tag: `stoico-${date.year}-${date.month}-${date.day}`, url: './' };
}

// ---------- Subscriptions ----------
// { [endpoint]: { subscription, time: "08:00", timeZone, lang, enabled, lastSent: "2026-12-05", created } }

let subs = {};
try {
  subs = JSON.parse(fs.readFileSync(SUBS_FILE, 'utf8'));
} catch { /* first start */ }

function saveSubs() {
  const tmp = `${SUBS_FILE}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(subs, null, 1), { mode: 0o600 });
  fs.renameSync(tmp, SUBS_FILE);
}

const dateKey = (p) => `${p.year}-${String(p.month).padStart(2, '0')}-${String(p.day).padStart(2, '0')}`;
const minutesOf = (hhmm) => {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
};

function validTimeZone(tz) {
  try {
    new Intl.DateTimeFormat('en', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

async function deliver(endpoint, message) {
  const entry = subs[endpoint];
  if (!entry) return 0;
  try {
    const status = await sendPush(entry.subscription, message, { vapid, subject: SUBJECT });
    if (status === 404 || status === 410) {
      delete subs[endpoint];
      saveSubs();
    }
    return status;
  } catch (err) {
    console.warn('push failed:', err.message);
    return 0;
  }
}

// ---------- Scheduler: every 30 s, send to everyone whose time has come today ----------

async function tick() {
  const now = new Date();
  let changed = false;
  for (const [endpoint, entry] of Object.entries(subs)) {
    if (!entry.enabled) continue;
    const local = partsInZone(now, entry.timeZone);
    const today = dateKey(local);
    const late = local.hour * 60 + local.minute - minutesOf(entry.time);
    // Due if the time has passed today, at most 3 hours ago (e.g. after a server restart).
    if (entry.lastSent === today || late < 0 || late > 180) continue;
    entry.lastSent = today;
    changed = true;
    deliver(endpoint, messageFor(local, entry.lang));
  }
  if (changed) saveSubs();
}

setInterval(() => tick().catch((e) => console.error(e)), 30_000);

// ---------- HTTP API ----------

function cors(req, res) {
  const origin = req.headers.origin;
  if (ALLOWED_ORIGINS.includes('*')) res.setHeader('Access-Control-Allow-Origin', '*');
  else if (origin && ALLOWED_ORIGINS.includes(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
}

function send(res, status, obj) {
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(obj));
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > 8192) {
        reject(new Error('too large'));
        req.destroy();
      } else chunks.push(c);
    });
    req.on('end', () => {
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}'));
      } catch {
        reject(new Error('bad json'));
      }
    });
    req.on('error', reject);
  });
}

function validSubscription(s) {
  return s && typeof s.endpoint === 'string' && /^https:\/\//.test(s.endpoint) && s.endpoint.length < 1000
    && s.keys && typeof s.keys.p256dh === 'string' && typeof s.keys.auth === 'string'
    && Buffer.from(s.keys.p256dh, 'base64url').length === 65 && Buffer.from(s.keys.auth, 'base64url').length === 16;
}

const server = http.createServer(async (req, res) => {
  cors(req, res);
  if (req.method === 'OPTIONS') return res.writeHead(204).end();
  const url = new URL(req.url, 'http://x');

  try {
    if (req.method === 'GET' && url.pathname === '/vapid-public-key') {
      return send(res, 200, { key: vapid.publicKey });
    }
    if (req.method === 'GET' && url.pathname === '/health') {
      return send(res, 200, { ok: true, subscriptions: Object.keys(subs).length });
    }

    if (req.method === 'POST' && url.pathname === '/subscribe') {
      const body = await readJson(req);
      const { subscription, time, timeZone, lang, enabled = true } = body;
      if (!validSubscription(subscription)) return send(res, 400, { error: 'subscription' });
      if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time || '')) return send(res, 400, { error: 'time' });
      if (!validTimeZone(timeZone)) return send(res, 400, { error: 'timeZone' });
      if (!LANGUAGES.includes(lang)) return send(res, 400, { error: 'lang' });
      const existing = subs[subscription.endpoint];
      if (!existing && Object.keys(subs).length >= MAX_SUBSCRIPTIONS) return send(res, 503, { error: 'full' });

      const local = partsInZone(new Date(), timeZone);
      const today = dateKey(local);
      // If today's time has already passed when (re)subscribing, start tomorrow,
      // unless the time was just moved later and today's message has not gone out yet.
      let lastSent = existing?.lastSent ?? null;
      if (lastSent !== today && local.hour * 60 + local.minute >= minutesOf(time)) lastSent = today;

      subs[subscription.endpoint] = {
        subscription: { endpoint: subscription.endpoint, keys: subscription.keys },
        time, timeZone, lang, enabled: !!enabled, lastSent,
        created: existing?.created ?? new Date().toISOString(),
      };
      saveSubs();
      return send(res, 200, { ok: true });
    }

    if (req.method === 'POST' && url.pathname === '/unsubscribe') {
      const { endpoint } = await readJson(req);
      if (subs[endpoint]) {
        delete subs[endpoint];
        saveSubs();
      }
      return send(res, 200, { ok: true });
    }

    if (req.method === 'POST' && url.pathname === '/test') {
      const { endpoint, lang } = await readJson(req);
      const entry = subs[endpoint];
      if (!entry) return send(res, 404, { error: 'unknown subscription' });
      const local = partsInZone(new Date(), entry.timeZone);
      const msg = messageFor(local, LANGUAGES.includes(lang) ? lang : entry.lang);
      const status = await deliver(endpoint, { ...msg, tag: `stoico-test-${Date.now()}` });
      return send(res, status >= 200 && status < 300 ? 200 : 502, { status });
    }

    send(res, 404, { error: 'not found' });
  } catch (err) {
    send(res, 400, { error: err.message });
  }
});

getTexts();
server.listen(PORT, HOST, () => {
  console.log(`Stoico push server on http://${HOST}:${PORT} (${Object.keys(subs).length} subscriptions)`);
  console.log(`VAPID public key: ${vapid.publicKey}`);
});
