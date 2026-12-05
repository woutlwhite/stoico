// Web Push: subscribes this browser at the Stoico push backend (push/, PHP on Hetzner webhosting).
// The server sends the daily text at the chosen time in the user's time zone.

// Address of the push backend (push/ on the Hetzner webhosting). VITE_PUSH_SERVER can override it.
export const SERVER = (import.meta.env.VITE_PUSH_SERVER || 'https://tasks.blosshaxat.at/stoico-push/index.php').replace(/\/+$/, '');

export const supported = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent)
  || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const standalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;

/** iPhone/iPad Safari only allows push for web apps opened from the Home Screen. */
export const needsHomeScreen = isIOS && !standalone;

function b64urlToBytes(s) {
  const pad = '='.repeat((4 - (s.length % 4)) % 4);
  const raw = atob((s + pad).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

async function post(path, body) {
  const res = await fetch(`${SERVER}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`${res.status} ${await res.text().catch(() => '')}`.trim());
  return res.json().catch(() => ({}));
}

async function registration() {
  return navigator.serviceWorker.ready;
}

export async function currentSubscription() {
  if (!supported) return null;
  const reg = await registration();
  return reg.pushManager.getSubscription();
}

function timeZone() {
  return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/Vienna';
}

/**
 * Asks for permission if needed, subscribes and sends time, time zone and language to the server.
 * Throws Error('denied') if the user blocks notifications.
 */
export async function enable({ time, lang, enabled = true }) {
  if (!supported) throw new Error('unsupported');
  if (!SERVER) throw new Error('noserver');
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') throw new Error('denied');

  const reg = await registration();
  let sub = await reg.pushManager.getSubscription();
  if (!sub) {
    const { key } = await fetch(`${SERVER}/vapid-public-key`).then((r) => r.json());
    sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64urlToBytes(key) });
  }
  await post('/subscribe', { subscription: sub.toJSON(), time, lang, enabled, timeZone: timeZone() });
  return sub;
}

/** Updates time / language / time zone of an existing subscription (no permission prompt). */
export async function sync({ time, lang, enabled }) {
  if (!supported || !SERVER || Notification.permission !== 'granted') return;
  const sub = await currentSubscription();
  if (!sub) return enabled ? enable({ time, lang, enabled }) : undefined;
  await post('/subscribe', { subscription: sub.toJSON(), time, lang, enabled, timeZone: timeZone() });
}

export async function disable() {
  const sub = await currentSubscription();
  if (!sub) return;
  if (SERVER) await post('/unsubscribe', { endpoint: sub.endpoint }).catch(() => {});
  await sub.unsubscribe();
}

export async function sendTest({ time, lang, enabled }) {
  const sub = (await currentSubscription()) || (await enable({ time, lang, enabled }));
  await post('/test', { endpoint: sub.endpoint, lang });
}
