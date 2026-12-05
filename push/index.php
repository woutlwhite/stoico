<?php
// Stoico push API:
//   GET  /vapid-public-key  → { key }
//   GET  /health            → { ok, subscriptions }
//   POST /subscribe         { subscription, time, timeZone, lang, enabled }
//   POST /unsubscribe       { endpoint }
//   POST /test              { endpoint, lang }   → sends today's text right away

declare(strict_types=1);
require __DIR__ . '/lib.php';

function respond(int $status, array $obj): void {
    http_response_code($status);
    header('Content-Type: application/json');
    echo json_encode($obj);
    exit;
}

// CORS
$origin = $_SERVER['HTTP_ORIGIN'] ?? '';
$allowed = config()['allowed_origins'];
if (in_array('*', $allowed, true)) header('Access-Control-Allow-Origin: *');
elseif ($origin !== '' && in_array($origin, $allowed, true)) {
    header("Access-Control-Allow-Origin: $origin");
    header('Vary: Origin');
}
header('Access-Control-Allow-Methods: GET, POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type');
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
if ($method === 'OPTIONS') { http_response_code(204); exit; }

// Route: works with the .htaccess rewrite (/stoico-push/subscribe) and without it (/stoico-push/index.php/subscribe).
$path = $_SERVER['PATH_INFO'] ?? '';
if ($path === '') {
    $uri = parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH);
    $base = rtrim(dirname($_SERVER['SCRIPT_NAME']), '/');
    $path = substr($uri, strlen($base));
}
$path = '/' . trim($path, '/');

function body(): array {
    $raw = file_get_contents('php://input', false, null, 0, 8193);
    if (strlen((string) $raw) > 8192) respond(413, ['error' => 'too large']);
    $data = json_decode($raw ?: '{}', true);
    if (!is_array($data)) respond(400, ['error' => 'bad json']);
    return $data;
}

function valid_subscription($s): bool {
    return is_array($s) && is_string($s['endpoint'] ?? null) && str_starts_with($s['endpoint'], 'https://')
        && strlen($s['endpoint']) < 1000 && is_string($s['keys']['p256dh'] ?? null) && is_string($s['keys']['auth'] ?? null)
        && strlen(b64url_decode($s['keys']['p256dh'])) === 65 && strlen(b64url_decode($s['keys']['auth'])) === 16;
}

try {
    if ($method === 'GET' && $path === '/vapid-public-key') respond(200, ['key' => vapid()['public']]);
    if ($method === 'GET' && ($path === '/health' || $path === '/')) {
        $n = with_subs(fn(&$s) => ['value' => count($s)]);
        respond(200, ['ok' => true, 'subscriptions' => $n, 'texts' => count(texts())]);
    }

    if ($method === 'POST' && $path === '/subscribe') {
        $b = body();
        $sub = $b['subscription'] ?? null;
        $time = $b['time'] ?? '';
        $tz = $b['timeZone'] ?? '';
        $lang = $b['lang'] ?? '';
        if (!valid_subscription($sub)) respond(400, ['error' => 'subscription']);
        if (!is_string($time) || !preg_match('/^([01]\d|2[0-3]):[0-5]\d$/', $time)) respond(400, ['error' => 'time']);
        if (!valid_time_zone($tz)) respond(400, ['error' => 'timeZone']);
        if (!in_array($lang, LANGUAGES, true)) respond(400, ['error' => 'lang']);
        $enabled = (bool) ($b['enabled'] ?? true);

        $ok = with_subs(function (&$subs) use ($sub, $time, $tz, $lang, $enabled) {
            $existing = $subs[$sub['endpoint']] ?? null;
            if (!$existing && count($subs) >= MAX_SUBSCRIPTIONS) return ['value' => false];
            $local = local_now($tz);
            $today = $local->format('Y-m-d');
            // If today's time has already passed when (re)subscribing, start tomorrow,
            // unless today's message has not gone out yet and the time was moved later.
            $lastSent = $existing['lastSent'] ?? null;
            if ($lastSent !== $today && (int) $local->format('G') * 60 + (int) $local->format('i') >= minutes_of($time)) {
                $lastSent = $today;
            }
            $subs[$sub['endpoint']] = [
                'subscription' => ['endpoint' => $sub['endpoint'], 'keys' => ['p256dh' => $sub['keys']['p256dh'], 'auth' => $sub['keys']['auth']]],
                'time' => $time, 'timeZone' => $tz, 'lang' => $lang, 'enabled' => $enabled, 'lastSent' => $lastSent,
                'created' => $existing['created'] ?? gmdate('c'),
            ];
            return ['value' => true, 'save' => true];
        });
        if (!$ok) respond(503, ['error' => 'full']);
        respond(200, ['ok' => true]);
    }

    if ($method === 'POST' && $path === '/unsubscribe') {
        $endpoint = body()['endpoint'] ?? '';
        with_subs(function (&$subs) use ($endpoint) {
            if (!is_string($endpoint) || !isset($subs[$endpoint])) return [];
            unset($subs[$endpoint]);
            return ['save' => true];
        });
        respond(200, ['ok' => true]);
    }

    if ($method === 'POST' && $path === '/test') {
        $b = body();
        $endpoint = $b['endpoint'] ?? '';
        $entry = with_subs(fn(&$subs) => ['value' => is_string($endpoint) ? ($subs[$endpoint] ?? null) : null]);
        if (!$entry) respond(404, ['error' => 'unknown subscription']);
        $lang = in_array($b['lang'] ?? '', LANGUAGES, true) ? $b['lang'] : $entry['lang'];
        $msg = message_for(local_now($entry['timeZone']), $lang);
        $msg['tag'] = 'stoico-test-' . time();
        $status = send_push($entry['subscription'], $msg);
        if ($status === 404 || $status === 410) {
            with_subs(function (&$subs) use ($endpoint) { unset($subs[$endpoint]); return ['save' => true]; });
        }
        respond($status >= 200 && $status < 300 ? 200 : 502, ['status' => $status]);
    }

    respond(404, ['error' => 'not found']);
} catch (Throwable $e) {
    error_log('stoico: ' . $e->getMessage());
    respond(500, ['error' => 'server']);
}
