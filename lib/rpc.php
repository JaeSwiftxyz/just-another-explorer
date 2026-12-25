<?php
declare(strict_types=1);

/**
 * Public Solana JSON-RPC: two endpoints, a short timeout, typed errors, a capped
 * disk cache. No keys, no paid provider, no other chains.
 */

const RPC_ENDPOINTS = [
    'https://api.mainnet-beta.solana.com',
    'https://solana-rpc.publicnode.com',
];
const RPC_TIMEOUT_S = 12;
const RPC_CACHE_CAP = 50 * 1024 * 1024;
const USER_AGENT = 'just-another-explorer/2.0 (+https://justanotherexplorer.com)';

function rpc_cache_dir(): string
{
    return getenv('SX_CACHE') ?: __DIR__ . '/../data/cache';
}

/** A keyed provider (env, or a file outside the web root) goes first; the public nodes back it up. */
function rpc_endpoints(): array
{
    $url = getenv('SX_RPC_URL') ?: '';
    $file = '/var/lib/just-another-explorer/rpc.json';
    if ($url === '' && is_readable($file)) {
        $url = (string) (json_decode((string) file_get_contents($file), true)['url'] ?? '');
    }
    if (!str_starts_with($url, 'https://')) {
        return RPC_ENDPOINTS;
    }
    // the alerts worker asks all day long, so it spares the keyed node's allowance
    return getenv('SX_PUBLIC_FIRST') ? [...RPC_ENDPOINTS, $url] : [$url, ...RPC_ENDPOINTS];
}

/** The API key of the keyed RPC, when it is a Helius endpoint; empty otherwise. */
function helius_key(): string
{
    $url = rpc_endpoints()[0] ?? '';
    if (stripos($url, 'helius') === false) {
        return '';
    }
    parse_str((string) parse_url($url, PHP_URL_QUERY), $query);
    return (string) ($query['api-key'] ?? '');
}

/** GET a JSON document (never cached here; callers decide). */
function helius_get(string $url): ?array
{
    $handle = curl_init($url);
    curl_setopt_array($handle, [CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 12, CURLOPT_CONNECTTIMEOUT => 5, CURLOPT_USERAGENT => USER_AGENT]);
    $raw = curl_exec($handle);
    if (curl_errno($handle) !== 0 || (int) curl_getinfo($handle, CURLINFO_RESPONSE_CODE) !== 200) {
        return null;
    }
    $decoded = json_decode((string) $raw, true);
    return is_array($decoded) ? $decoded : null;
}

function rpc_http(string $endpoint, array $body): array
{
    $handle = curl_init($endpoint);
    curl_setopt_array($handle, [
        CURLOPT_POST => true,
        CURLOPT_HTTPHEADER => ['content-type: application/json'],
        CURLOPT_POSTFIELDS => json_encode($body),
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_TIMEOUT => RPC_TIMEOUT_S,
        CURLOPT_CONNECTTIMEOUT => 6,
        CURLOPT_USERAGENT => USER_AGENT,
    ]);
    $raw = curl_exec($handle);
    $errno = curl_errno($handle);
    $status = (int) curl_getinfo($handle, CURLINFO_RESPONSE_CODE);

    if ($errno === CURLE_OPERATION_TIMEDOUT) {
        return ['error' => 'timeout'];
    }
    if ($errno !== 0) {
        return ['error' => 'offline'];
    }
    if ($status === 401 || $status === 403) {
        return ['error' => 'forbidden'];
    }
    if ($status === 429) {
        return ['error' => '429'];
    }
    if ($status >= 500) {
        return ['error' => 'offline'];
    }
    $decoded = json_decode((string) $raw, true);
    if (!is_array($decoded)) {
        return ['error' => 'malformed'];
    }
    return $decoded;
}

function rpc_cache_prune(int $cap = RPC_CACHE_CAP): void
{
    $dir = rpc_cache_dir();
    if (!is_dir($dir)) {
        return;
    }
    $files = glob($dir . '/*.json') ?: [];
    $total = 0;
    $times = [];
    foreach ($files as $file) {
        $total += filesize($file);
        $times[$file] = filemtime($file);
    }
    if ($total <= $cap) {
        return;
    }
    asort($times);
    foreach ($times as $file => $time) {
        if ($total <= $cap) {
            break;
        }
        $total -= filesize($file);
        unlink($file);
    }
}

function rpc_call(string $method, array $params, int $ttl, ?callable $fetcher = null): array
{
    $out = rpc_attempt($method, $params, $ttl, $fetcher);
    // a rate limit answers at once and usually clears in a moment; a timeout does not
    if ($out['error'] === 'rate-limited') {
        usleep(400000);
        $out = rpc_attempt($method, $params, $ttl, $fetcher);
    }
    return $out;
}

function rpc_attempt(string $method, array $params, int $ttl, ?callable $fetcher): array
{
    $dir = rpc_cache_dir();
    $key = $dir . '/rpc-' . sha1($method . '|' . json_encode($params)) . '.json';
    if ($ttl > 0 && is_file($key) && time() - (int) filemtime($key) < $ttl) {
        $hit = json_decode((string) file_get_contents($key), true);
        if (is_array($hit) && array_key_exists('result', $hit)) {
            return ['result' => $hit['result'], 'error' => null];
        }
    }

    $fetcher = $fetcher ?? 'rpc_http';
    $lastError = 'offline';
    // once an endpoint could not be asked, a later refusal or null proves nothing
    $transportError = null;
    foreach (rpc_endpoints() as $endpoint) {
        $out = $fetcher($endpoint, ['jsonrpc' => '2.0', 'id' => 1, 'method' => $method, 'params' => $params]);
        $error = $out['error'] ?? null;
        if ($error !== null) {
            if (is_array($error)) {
                $code = (int) ($error['code'] ?? 0);
                $lastError = 'rpc:' . ($error['message'] ?? 'RPC error');
                if (!in_array($code, [-32601, -32004, -32005, -32009, -32403], true)) {
                    return ['result' => null, 'error' => $transportError ?? $lastError];
                }
                continue;
            }
            $lastError = match ($error) {
                'timeout' => 'timeout',
                '429' => 'rate-limited',
                'malformed' => 'malformed',
                'forbidden' => 'forbidden',
                default => 'offline',
            };
            $transportError ??= $lastError;
            continue;
        }

        if (!array_key_exists('result', $out)) {
            $lastError = 'malformed';
            $transportError ??= $lastError;
            continue;
        }
        if ($out['result'] === null) {
            return ['result' => null, 'error' => $transportError ?? 'not-found'];
        }

        if ($ttl > 0) {
            if (!is_dir($dir)) {
                mkdir($dir, 0775, true);
            }
            file_put_contents($key, json_encode($out));
            rpc_cache_prune();
        }
        return ['result' => $out['result'], 'error' => null];
    }

    return ['result' => null, 'error' => $transportError ?? $lastError];
}

/** A wallet's parsed history from the keyed node, newest first, 100 a page. Null without a key or an answer. */
function helius_history(string $id, int $pages = 1, int $since = 0): ?array
{
    if (helius_key() === '') {
        return null;
    }
    $deadline = microtime(true) + 20;
    $out = null;
    $before = '';
    for ($page = 0; $page < $pages && microtime(true) < $deadline; $page++) {
        $url = 'https://api.helius.xyz/v0/addresses/' . rawurlencode($id) . '/transactions?limit=100' . $before . '&api-key=' . rawurlencode(helius_key());
        // this API allows about two requests a second and says so with an error
        for ($try = 0, $rows = helius_get($url); $rows === null && $try < 3; $try++) {
            usleep(700000);
            $rows = helius_get($url);
        }
        if ($rows === null) {
            break;
        }
        $out = [...($out ?? []), ...$rows];
        if (count($rows) < 100 || (int) (end($rows)['timestamp'] ?? 0) < $since) {
            break;
        }
        $before = '&before=' . rawurlencode((string) end($rows)['signature']);
    }
    return $out;
}
