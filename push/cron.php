<?php
// Sends the daily text to everyone whose reminder time has come today.
// Run by the hosting's cron job, ideally every 5 minutes (works with @hourly too,
// then messages arrive up to an hour late):
//   */5 * * * *  /usr/bin/php84 /usr/home/USER/public_html/tasks/stoico-push/cron.php

declare(strict_types=1);
if (PHP_SAPI !== 'cli') { http_response_code(403); exit; }
require __DIR__ . '/lib.php';

$due = with_subs(function (&$subs) {
    $due = [];
    foreach ($subs as $endpoint => &$e) {
        if (empty($e['enabled'])) continue;
        $local = local_now($e['timeZone']);
        $today = $local->format('Y-m-d');
        $late = (int) $local->format('G') * 60 + (int) $local->format('i') - minutes_of($e['time']);
        // Due once per day, once the time has passed (at most 3 hours late).
        if (($e['lastSent'] ?? null) === $today || $late < 0 || $late > 180) continue;
        $e['lastSent'] = $today;
        $due[$endpoint] = message_for($local, $e['lang']) + ['_sub' => $e['subscription']];
    }
    return ['value' => $due, 'save' => (bool) $due];
});

$gone = [];
foreach ($due as $endpoint => $msg) {
    $sub = $msg['_sub'];
    unset($msg['_sub']);
    try {
        $status = send_push($sub, $msg);
    } catch (Throwable $e) {
        $status = 0;
        error_log('stoico push failed: ' . $e->getMessage());
    }
    if ($status === 404 || $status === 410) $gone[] = $endpoint;
    echo date('c') . " $status " . parse_url($endpoint, PHP_URL_HOST) . "\n";
}
if ($gone) {
    with_subs(function (&$subs) use ($gone) {
        foreach ($gone as $g) unset($subs[$g]);
        return ['save' => true];
    });
}
