<?php
declare(strict_types=1);

/**
 * Browser alerts. A push carries no text: the browser is only woken up, then asks us what happened,
 * so nothing about a wallet passes through the browser maker's push service.
 */

const ALERT_WALLETS = 10;
const ALERT_SUBSCRIPTIONS = 300;
// the only places a browser's push address can point, so nobody can aim our server elsewhere
const PUSH_HOSTS = '/^(fcm\.googleapis\.com|android\.googleapis\.com|[a-z0-9.-]+\.push\.services\.mozilla\.com|updates\.push\.services\.mozilla\.com|[a-z0-9.-]+\.push\.apple\.com|[a-z0-9.-]+\.notify\.windows\.com)$/';

/** Kept outside the cache, which every deploy empties. */
function alerts_dir(): string
{
    $dir = getenv('SX_ALERTS') ?: '/var/lib/just-another-explorer/alerts';
    if (!is_dir($dir)) {
        @mkdir($dir, 0750, true);
    }
    return $dir;
}

function alerts_file(string $endpoint): string
{
    return alerts_dir() . '/sub-' . sha1($endpoint) . '.json';
}

/** Reads, changes and saves one file while nobody else can. $change returns the new content, or null to delete it. */
function alerts_edit(string $file, callable $change): ?array
{
    $lock = @fopen(alerts_dir() . '/lock', 'c');
    if ($lock === false || !flock($lock, LOCK_EX)) {
        return null;
    }
    $saved = is_file($file) ? json_decode((string) file_get_contents($file), true) : null;
    $next = $change(is_array($saved) ? $saved : null);
    if ($next !== null) {
        file_put_contents($file . '.new', json_encode($next));
        rename($file . '.new', $file);
    } elseif (is_file($file)) {
        unlink($file);
    }
    flock($lock, LOCK_UN);
    return $next;
}

function alerts_b64(string $bytes): string
{
    return rtrim(strtr(base64_encode($bytes), '+/', '-_'), '=');
}

/** Our push identity: made on first use and kept, since every subscription is tied to it. */
function alerts_key(): ?OpenSSLAsymmetricKey
{
    $file = alerts_dir() . '/key.json';
    $saved = alerts_edit($file, function (?array $saved): ?array {
        if ($saved !== null) {
            return $saved;
        }
        $key = openssl_pkey_new(['private_key_type' => OPENSSL_KEYTYPE_EC, 'curve_name' => 'prime256v1']);
        return $key !== false && openssl_pkey_export($key, $pem) ? ['pem' => $pem] : null;
    });
    if ($saved === null) {
        return null;
    }
    @chmod($file, 0600);
    return openssl_pkey_get_private($saved['pem']) ?: null;
}

function alerts_public(OpenSSLAsymmetricKey $key): string
{
    $ec = openssl_pkey_get_details($key)['ec'];
    return alerts_b64("\x04" . str_pad($ec['x'], 32, "\0", STR_PAD_LEFT) . str_pad($ec['y'], 32, "\0", STR_PAD_LEFT));
}

/** The signed note that proves to a push service who is calling. */
function alerts_token(OpenSSLAsymmetricKey $key, string $endpoint, int $now): string
{
    $head = alerts_b64((string) json_encode(['typ' => 'JWT', 'alg' => 'ES256']));
    $body = alerts_b64((string) json_encode(['aud' => 'https://' . parse_url($endpoint, PHP_URL_HOST), 'exp' => $now + 43200, 'sub' => 'https://justanotherexplorer.com/'], JSON_UNESCAPED_SLASHES));
    openssl_sign("$head.$body", $der, $key, OPENSSL_ALGO_SHA256);
    // OpenSSL wraps the two 32-byte numbers in DER; the web wants them bare
    $raw = '';
    for ($i = 0, $at = 2; $i < 2; $i++) {
        $length = ord($der[$at + 1]);
        $raw .= str_pad(ltrim(substr($der, $at + 2, $length), "\0"), 32, "\0", STR_PAD_LEFT);
        $at += 2 + $length;
    }
    return "$head.$body." . alerts_b64($raw);
}

/** Wakes a browser up. Returns the push service's status; 404 and 410 mean the subscription is gone. */
function alerts_wake(string $endpoint): int
{
    $key = alerts_key();
    if ($key === null) {
        return 0;
    }
    $handle = curl_init($endpoint);
    curl_setopt_array($handle, [
        CURLOPT_POST => true, CURLOPT_POSTFIELDS => '', CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 8, CURLOPT_FOLLOWLOCATION => false,
        CURLOPT_PROTOCOLS => CURLPROTO_HTTPS,
        CURLOPT_HTTPHEADER => ['TTL: 3600', 'Urgency: high', 'Content-Length: 0', 'Authorization: vapid t=' . alerts_token($key, $endpoint, time()) . ', k=' . alerts_public($key)],
    ]);
    curl_exec($handle);
    return (int) curl_getinfo($handle, CURLINFO_RESPONSE_CODE);
}

/** Queues a message for one browser and wakes it; forgets browsers that are gone. */
function alerts_send(string $endpoint, array $news, callable $wake): void
{
    $kept = alerts_edit(alerts_file($endpoint), fn(?array $sub) => $sub === null ? null : ['news' => array_slice([...$sub['news'], $news], -10)] + $sub);
    if ($kept !== null && in_array($wake($endpoint), [404, 410], true)) {
        alerts_edit(alerts_file($endpoint), fn() => null);
    }
}

function alerts_endpoint(mixed $value): ?string
{
    $parts = is_string($value) && strlen($value) < 1000 ? parse_url($value) : false;
    $ok = is_array($parts) && ($parts['scheme'] ?? '') === 'https' && !isset($parts['port']) && !isset($parts['user']) && preg_match(PUSH_HOSTS, $parts['host'] ?? '') === 1;
    return $ok ? $value : null;
}

/** GET gives the public key; POST saves which wallets a browser wants to hear about. An empty list turns alerts off. */
function api_alerts(?array $payload, string $ip, ?callable $wake = null): array
{
    if (!limits_take('alerts', $ip)['allowed']) {
        return api_error(429, 'rate-limited');
    }
    if ($payload === null) {
        $key = alerts_key();
        return $key === null ? api_error(502, 'offline') : api_ok_body(['key' => alerts_public($key)]);
    }
    $endpoint = alerts_endpoint($payload['endpoint'] ?? null);
    $wallets = is_array($payload['wallets'] ?? null) ? $payload['wallets'] : null;
    if ($endpoint === null || $wallets === null) {
        return api_error(400, 'unknown');
    }
    $clean = [];
    foreach (array_slice($wallets, 0, ALERT_WALLETS) as $id) {
        if (is_string($id) && sol_detect($id)['type'] === 'address') {
            $clean[] = $id;
        }
    }
    $file = alerts_file($endpoint);
    if ($clean === []) {
        alerts_edit($file, fn() => null);
        return api_ok_body(['wallets' => 0]);
    }
    $isNew = !is_file($file);
    if ($isNew && count(glob(alerts_dir() . '/sub-*.json') ?: []) >= ALERT_SUBSCRIPTIONS) {
        return api_error(503, 'full');
    }
    if (alerts_edit($file, fn(?array $sub) => ['endpoint' => $endpoint, 'wallets' => $clean, 'news' => $sub['news'] ?? []]) === null) {
        return api_error(502, 'offline');
    }
    if ($isNew) {
        alerts_send($endpoint, ['title' => 'Alerts are on', 'body' => 'You will hear from us when a wallet you watch moves money or a perps trade gets close to liquidation.', 'url' => '/explorer/watchlist'], $wake ?? 'alerts_wake');
    }
    return api_ok_body(['wallets' => count($clean)]);
}

/** What a woken browser should show. Each message is handed over once. */
function api_alert_news(array $payload, string $ip): array
{
    $endpoint = alerts_endpoint($payload['endpoint'] ?? null);
    if ($endpoint === null) {
        return api_error(400, 'unknown');
    }
    $news = [];
    alerts_edit(alerts_file($endpoint), function (?array $sub) use (&$news): ?array {
        $news = $sub['news'] ?? [];
        return $sub === null ? null : ['news' => []] + $sub;
    });
    return api_ok_body(['news' => $news]);
}

/** How much of the room between entry and liquidation is left, 1 at entry and 0 at liquidation. Null if the venue does not say. */
function liquidation_room(array $position): ?float
{
    $entry = $position['entry_price'] ?? null;
    $mark = $position['mark_price'] ?? null;
    $liq = $position['liq_price'] ?? null;
    if ($entry === null || $mark === null || $liq === null || abs($entry - $liq) < 1e-12) {
        return null;
    }
    return max(0.0, ($mark - $liq) / ($entry - $liq));
}

/** One round over every watched wallet. Run by alerts-worker.php twice a minute. */
function alerts_round(callable $rpc, callable $positions, callable $wake, int $now, ?callable $sw = null): void
{
    $watchers = [];
    foreach (glob(alerts_dir() . '/sub-*.json') ?: [] as $file) {
        $sub = json_decode((string) file_get_contents($file), true);
        foreach ($sub['wallets'] ?? [] as $wallet) {
            $watchers[$wallet][] = $sub['endpoint'];
        }
    }
    $stateFile = alerts_dir() . '/state.json';
    $old = is_file($stateFile) ? (array) json_decode((string) file_get_contents($stateFile), true) : [];
    $state = [];
    foreach ($watchers as $id => $browsers) {
        $id = (string) $id;
        $seen = $old[$id] ?? ['last' => null, 'warned' => [], 'perps_at' => 0];
        $news = [];

        $found = $rpc('getSignaturesForAddress', [$id, ['limit' => 10, 'commitment' => 'confirmed']], 0);
        if (($found['error'] ?? null) === null) {
            $entries = $found['result'] ?? [];
            $new = [];
            foreach ($entries as $entry) {
                if ($entry['signature'] === $seen['last']) {
                    break;
                }
                $new[] = $entry;
            }
            // the first look only marks the place; old transactions are not news
            foreach ($seen['last'] === null ? [] : array_reverse($new) as $entry) {
                $raw = $rpc('getTransaction', [$entry['signature'], ['maxSupportedTransactionVersion' => 1, 'encoding' => 'jsonParsed', 'commitment' => 'confirmed']], 0);
                if (($raw['error'] ?? null) !== null) {
                    break;
                }
                $seen['last'] = $entry['signature'];
                // dust and made-up tokens are how strangers get into a wallet's history, so they stay quiet
                $real = array_filter(wallet_deltas($raw, $id)[0], fn($delta, $mint) => $mint === SOL_MINT ? abs($delta) >= SOL_DUST_LAMPORTS / 1e9 : token_meta((string) $mint) !== null, ARRAY_FILTER_USE_BOTH);
                if (($raw['result']['meta']['err'] ?? null) === null && $real !== []) {
                    $news[] = ['body' => history_summary($raw, $id, api_labels(array_merge(...array_map(fn($f) => [$f['from'], $f['to']], tx_flows($raw)) ?: [[]]), $sw), fn(string $mint) => token_meta($mint)['symbol'] ?? 'tokens'), 'url' => '/explorer/tx/' . $entry['signature']];
                }
            }
            $seen['last'] ??= (string) ($entries[0]['signature'] ?? '');
        }

        if ($now >= $seen['perps_at']) {
            $open = $positions($id);
            $near = [];
            foreach ($open ?? [] as $p) {
                $room = liquidation_room($p);
                $key = $p['key'] . $p['side'];
                // warned once at a quarter of the room, and again only after it has recovered past half
                if ($room !== null && ($room < 0.25 || ($room < 0.5 && in_array($key, $seen['warned'], true)))) {
                    $near[] = $key;
                    if (!in_array($key, $seen['warned'], true)) {
                        $news[] = ['body' => ucfirst($p['side']) . ' ' . $p['market'] . ' on ' . $p['venue'] . ' is close to liquidation: price ' . api_price_text($p['mark_price']) . ', liquidates at ' . api_price_text($p['liq_price']) . '.', 'url' => '/explorer/address/' . $id];
                    }
                }
            }
            if ($open !== null) {
                $seen['warned'] = $near;
            }
            $seen['perps_at'] = $open === [] ? $now + 180 : $now;
        }
        $state[$id] = $seen;
        foreach ($news as $item) {
            foreach ($browsers as $endpoint) {
                alerts_send($endpoint, ['title' => 'Wallet ' . sol_short($id)] + $item, $wake);
            }
        }
    }
    file_put_contents($stateFile, json_encode($state));
}

function api_price_text(float $price): string
{
    if ($price >= 1) {
        return '$' . number_format($price, 2);
    }
    return $price <= 0 ? '$0' : '$' . rtrim(number_format($price, 3 - (int) floor(log10($price))), '0');
}
