<?php
// Copy to config.php and adjust. config.php is not in git.
return [
    // Where the web app runs (CORS).
    'allowed_origins' => ['https://woutlwhite.github.io'],
    // Contact for the push services (required by VAPID).
    'vapid_subject' => 'mailto:you@example.com',
    // Subscriptions + VAPID key. Best outside public_html, e.g. /usr/home/USER/stoico-data
    'data_dir' => __DIR__ . '/data',
    // The texts are read from the published web app.
    'texts_url' => 'https://woutlwhite.github.io/stoico/data/texts.json',
];
