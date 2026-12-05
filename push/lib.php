<?php
// Stoico push backend for PHP webhosting (no Composer, no extensions beyond openssl + curl).
// Web Push: RFC 8291 (aes128gcm) + RFC 8292 (VAPID), implemented with ext-openssl.

declare(strict_types=1);

const LANGUAGES = ['it', 'es', 'de'];
const MAX_SUBSCRIPTIONS = 10000;

function config(): array {
    static $cfg = null;
    if ($cfg === null) {
        $defaults = [
            'allowed_origins' => ['https://woutlwhite.github.io'],
            'vapid_subject' => 'mailto:admin@example.com',
            'data_dir' => __DIR__ . '/data',
            'texts_url' => 'https://woutlwhite.github.io/stoico/data/texts.json',
        ];
        $file = __DIR__ . '/config.php';
        $cfg = array_merge($defaults, is_file($file) ? (require $file) : []);
        if (!is_dir($cfg['data_dir'])) mkdir($cfg['data_dir'], 0700, true);
    }
    return $cfg;
}

function data_path(string $name): string {
    return rtrim(config()['data_dir'], '/') . '/' . $name;
}

function b64url_encode(string $s): string {
    return rtrim(strtr(base64_encode($s), '+/', '-_'), '=');
}

function b64url_decode(string $s): string {
    $d = base64_decode(strtr($s, '-_', '+/') . str_repeat('=', (4 - strlen($s) % 4) % 4), true);
    return $d === false ? '' : $d;
}

// ---------- Texts (fetched from GitHub Pages, cached) ----------

function http_get(string $url): ?string {
    $ch = curl_init($url);
    curl_setopt_array($ch, [CURLOPT_RETURNTRANSFER => true, CURLOPT_FOLLOWLOCATION => true, CURLOPT_TIMEOUT => 20]);
    $body = curl_exec($ch);
    $status = curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
    curl_close($ch);
    return ($body !== false && $status === 200) ? $body : null;
}

function texts(): array {
    static $texts = null;
    if ($texts !== null) return $texts;
    $cache = data_path('texts.json');
    if (!is_file($cache) || filemtime($cache) < time() - 6 * 3600) {
        $body = http_get(config()['texts_url']);
        if ($body !== null && is_array(json_decode($body, true))) {
            file_put_contents($cache . '.tmp', $body);
            rename($cache . '.tmp', $cache);
        } elseif (is_file($cache)) {
            touch($cache); // keep the old copy, retry later
        }
    }
    $texts = is_file($cache) ? (json_decode((string) file_get_contents($cache), true) ?: []) : [];
    usort($texts, fn($a, $b) => $a['day'] <=> $b['day']);
    return $texts;
}

// ---------- Same rules as shared/stoic.js ----------

const AUTHORS = [
    'marcus' => ['it' => 'Marco Aurelio', 'es' => 'Marco Aurelio', 'de' => 'Marc Aurel'],
    'epictetus' => ['it' => 'Epitteto', 'es' => 'Epicteto', 'de' => 'Epiktet'],
    'seneca' => ['it' => 'Seneca', 'es' => 'Séneca', 'de' => 'Seneca'],
];

/** Days since 1 Jan 2026 (local date), modulo the number of texts. */
function day_index(DateTimeImmutable $local, int $count): int {
    $a = gmmktime(0, 0, 0, (int) $local->format('n'), (int) $local->format('j'), (int) $local->format('Y'));
    $days = intdiv($a - gmmktime(0, 0, 0, 1, 1, 2026), 86400);
    return (($days % $count) + $count) % $count;
}

function excerpt(string $text): string {
    $text = trim($text);
    $sentence = preg_match('/^.*?[.?!](?=\s|$)/su', $text, $m) ? $m[0] : $text;
    if (mb_strlen($sentence) > 150) {
        $cut = mb_substr($sentence, 0, 150);
        $space = mb_strrpos($cut, ' ');
        $sentence = ($space ? mb_substr($cut, 0, $space) : $cut) . '…';
    }
    return $sentence;
}

function message_for(DateTimeImmutable $local, string $lang): array {
    $all = texts();
    if (!$all) return ['title' => 'Stoico', 'body' => '', 'tag' => 'stoico', 'url' => './'];
    $item = $all[day_index($local, count($all))];
    $text = $item[$lang] ?? $item['de'];
    return [
        'title' => 'Stoico · ' . (AUTHORS[$item['author']][$lang] ?? $item['author']),
        'body' => excerpt($text),
        'tag' => 'stoico-' . $local->format('Y-m-d'),
        'url' => './',
    ];
}

// ---------- Subscriptions (JSON file, locked) ----------
// { endpoint: { subscription, time: "08:00", timeZone, lang, enabled, lastSent: "2026-12-05", created } }

/** Runs $fn with the subscription list; saves it if $fn returns true. */
function with_subs(callable $fn) {
    $file = data_path('subscriptions.json');
    $fh = fopen($file, 'c+');
    flock($fh, LOCK_EX);
    $subs = json_decode(stream_get_contents($fh) ?: '{}', true) ?: [];
    $result = $fn($subs);
    if ($result['save'] ?? false) {
        ftruncate($fh, 0);
        rewind($fh);
        fwrite($fh, json_encode($subs, JSON_UNESCAPED_SLASHES | JSON_PRETTY_PRINT));
        fflush($fh);
    }
    flock($fh, LOCK_UN);
    fclose($fh);
    return $result['value'] ?? null;
}

// ---------- VAPID keys ----------

function ec_public_raw($key): string {
    $d = openssl_pkey_get_details($key)['ec'];
    return "\x04" . str_pad($d['x'], 32, "\0", STR_PAD_LEFT) . str_pad($d['y'], 32, "\0", STR_PAD_LEFT);
}

function new_ec_key() {
    return openssl_pkey_new(['curve_name' => 'prime256v1', 'private_key_type' => OPENSSL_KEYTYPE_EC]);
}

/** ['private' => key, 'public' => base64url raw point]; created on first use. */
function vapid(): array {
    static $v = null;
    if ($v) return $v;
    $file = data_path('vapid.pem');
    if (!is_file($file)) {
        openssl_pkey_export(new_ec_key(), $pem);
        file_put_contents($file, $pem);
        chmod($file, 0600);
    }
    $key = openssl_pkey_get_private((string) file_get_contents($file));
    return $v = ['private' => $key, 'public' => b64url_encode(ec_public_raw($key))];
}

/** DER ECDSA signature → raw r||s (64 bytes). */
function der_to_raw(string $der): string {
    $pos = 2;
    $out = '';
    for ($i = 0; $i < 2; $i++) {
        $len = ord($der[$pos + 1]);
        $int = substr($der, $pos + 2, $len);
        $out .= str_pad(ltrim($int, "\0"), 32, "\0", STR_PAD_LEFT);
        $pos += 2 + $len;
    }
    return $out;
}

function vapid_jwt(string $audience): string {
    $data = b64url_encode('{"typ":"JWT","alg":"ES256"}') . '.' . b64url_encode(json_encode([
        'aud' => $audience,
        'exp' => time() + 12 * 3600,
        'sub' => config()['vapid_subject'],
    ], JSON_UNESCAPED_SLASHES));
    openssl_sign($data, $der, vapid()['private'], OPENSSL_ALGO_SHA256);
    return $data . '.' . b64url_encode(der_to_raw($der));
}

// ---------- Payload encryption (aes128gcm, one record) ----------

function public_key_from_raw(string $raw) {
    // SubjectPublicKeyInfo for a prime256v1 point.
    $der = hex2bin('3059301306072a8648ce3d020106082a8648ce3d030107034200') . $raw;
    $pem = "-----BEGIN PUBLIC KEY-----\n" . chunk_split(base64_encode($der), 64, "\n") . "-----END PUBLIC KEY-----\n";
    return openssl_pkey_get_public($pem);
}

function encrypt_payload(string $payload, string $p256dh, string $auth): string {
    $uaPublic = b64url_decode($p256dh);
    $authSecret = b64url_decode($auth);
    $local = new_ec_key();
    $asPublic = ec_public_raw($local);
    $shared = openssl_pkey_derive(public_key_from_raw($uaPublic), $local, 32);
    if ($shared === false) throw new RuntimeException('ECDH failed');
    $shared = str_pad($shared, 32, "\0", STR_PAD_LEFT);

    $prkKey = hash_hmac('sha256', $shared, $authSecret, true);
    $ikm = hash_hmac('sha256', "WebPush: info\0" . $uaPublic . $asPublic . "\x01", $prkKey, true);
    $salt = random_bytes(16);
    $prk = hash_hmac('sha256', $ikm, $salt, true);
    $cek = substr(hash_hmac('sha256', "Content-Encoding: aes128gcm\0\x01", $prk, true), 0, 16);
    $nonce = substr(hash_hmac('sha256', "Content-Encoding: nonce\0\x01", $prk, true), 0, 12);

    $cipher = openssl_encrypt($payload . "\x02", 'aes-128-gcm', $cek, OPENSSL_RAW_DATA, $nonce, $tag);
    return $salt . pack('N', 4096) . chr(strlen($asPublic)) . $asPublic . $cipher . $tag;
}

/** Sends one push message; returns the HTTP status (201 ok, 404/410 = gone). */
function send_push(array $subscription, array $message): int {
    $endpoint = $subscription['endpoint'];
    $body = encrypt_payload(json_encode($message, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
        $subscription['keys']['p256dh'], $subscription['keys']['auth']);
    $u = parse_url($endpoint);
    $audience = $u['scheme'] . '://' . $u['host'] . (isset($u['port']) ? ':' . $u['port'] : '');
    $ch = curl_init($endpoint);
    curl_setopt_array($ch, [
        CURLOPT_POST => true,
        CURLOPT_POSTFIELDS => $body,
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_TIMEOUT => 15,
        CURLOPT_HTTPHEADER => [
            'Content-Type: application/octet-stream',
            'Content-Encoding: aes128gcm',
            'TTL: ' . (12 * 3600),
            'Urgency: normal',
            'Authorization: vapid t=' . vapid_jwt($audience) . ', k=' . vapid()['public'],
        ],
    ]);
    $res = curl_exec($ch);
    $status = (int) curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
    curl_close($ch);
    if ($status >= 400) error_log("stoico push $status $audience: " . substr((string) $res, 0, 200));
    return $status;
}

function valid_time_zone($tz): bool {
    return is_string($tz) && in_array($tz, DateTimeZone::listIdentifiers(DateTimeZone::ALL_WITH_BC), true);
}

function local_now(string $tz): DateTimeImmutable {
    return new DateTimeImmutable('now', new DateTimeZone($tz));
}

function minutes_of(string $hhmm): int {
    [$h, $m] = array_map('intval', explode(':', $hhmm));
    return $h * 60 + $m;
}
