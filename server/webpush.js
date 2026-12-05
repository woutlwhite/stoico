// Minimal Web Push sender (RFC 8291 aes128gcm + RFC 8292 VAPID) using only node:crypto.
// No npm packages needed.

import crypto from 'node:crypto';
import fs from 'node:fs';

export const b64url = (buf) => Buffer.from(buf).toString('base64url');
const fromB64url = (s) => Buffer.from(s, 'base64url');

/** Loads the VAPID key pair from `file`, creating it on first start. */
export function loadVapidKeys(file) {
  if (!fs.existsSync(file)) {
    const { privateKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
    fs.writeFileSync(file, JSON.stringify(privateKey.export({ format: 'jwk' }), null, 2), { mode: 0o600 });
    console.log(`Created new VAPID keys in ${file}`);
  }
  const jwk = JSON.parse(fs.readFileSync(file, 'utf8'));
  const privateKey = crypto.createPrivateKey({ key: jwk, format: 'jwk' });
  // Uncompressed public point: 0x04 || X || Y
  const publicKey = Buffer.concat([Buffer.from([4]), fromB64url(jwk.x), fromB64url(jwk.y)]);
  return { privateKey, publicKey: b64url(publicKey) };
}

function vapidJwt(audience, subject, privateKey) {
  const header = b64url(JSON.stringify({ typ: 'JWT', alg: 'ES256' }));
  const payload = b64url(JSON.stringify({
    aud: audience,
    exp: Math.floor(Date.now() / 1000) + 12 * 3600,
    sub: subject,
  }));
  const data = `${header}.${payload}`;
  const sig = crypto.sign('sha256', Buffer.from(data), { key: privateKey, dsaEncoding: 'ieee-p1363' });
  return `${data}.${b64url(sig)}`;
}

const hmac = (key, data) => crypto.createHmac('sha256', key).update(data).digest();

/** Encrypts `payload` for one subscription (single record, aes128gcm). */
function encrypt(payload, p256dh, auth) {
  const uaPublic = fromB64url(p256dh);
  const authSecret = fromB64url(auth);

  const ecdh = crypto.createECDH('prime256v1');
  const asPublic = ecdh.generateKeys();
  const shared = ecdh.computeSecret(uaPublic);

  // IKM = HKDF(auth_secret, ecdh_secret, "WebPush: info" || 0 || ua_public || as_public, 32)
  const prkKey = hmac(authSecret, shared);
  const keyInfo = Buffer.concat([Buffer.from('WebPush: info\0'), uaPublic, asPublic, Buffer.from([1])]);
  const ikm = hmac(prkKey, keyInfo);

  const salt = crypto.randomBytes(16);
  const prk = hmac(salt, ikm);
  const cek = hmac(prk, Buffer.concat([Buffer.from('Content-Encoding: aes128gcm\0'), Buffer.from([1])])).subarray(0, 16);
  const nonce = hmac(prk, Buffer.concat([Buffer.from('Content-Encoding: nonce\0'), Buffer.from([1])])).subarray(0, 12);

  const plain = Buffer.concat([Buffer.from(payload), Buffer.from([2])]); // 0x02 = last record
  const cipher = crypto.createCipheriv('aes-128-gcm', cek, nonce);
  const body = Buffer.concat([cipher.update(plain), cipher.final(), cipher.getAuthTag()]);

  const rs = Buffer.alloc(4);
  rs.writeUInt32BE(4096);
  return Buffer.concat([salt, rs, Buffer.from([asPublic.length]), asPublic, body]);
}

/**
 * Sends one push message. Returns the HTTP status of the push service.
 * 201 = ok; 404/410 = subscription is gone and should be deleted.
 */
export async function sendPush(subscription, payload, { vapid, subject, ttl = 12 * 3600 }) {
  const { endpoint, keys } = subscription;
  const body = encrypt(JSON.stringify(payload), keys.p256dh, keys.auth);
  const audience = new URL(endpoint).origin;
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/octet-stream',
      'Content-Encoding': 'aes128gcm',
      TTL: String(ttl),
      Urgency: 'normal',
      Authorization: `vapid t=${vapidJwt(audience, subject, vapid.privateKey)}, k=${vapid.publicKey}`,
    },
    body,
  });
  if (res.status >= 400) {
    const text = await res.text().catch(() => '');
    console.warn(`push ${res.status} ${audience}: ${text.slice(0, 200)}`);
  }
  return res.status;
}
