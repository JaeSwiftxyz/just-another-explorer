<?php
declare(strict_types=1);

/** Token icon proxy: host allowlist, raster-only validation, capped disk cache, monogram fallback. */

const LOGO_HOSTS = [
    'static.datapi.jup.ag',
    'xstocks-metadata.backed.fi',
    'cdn.ondo.finance',
    'raw.githubusercontent.com',
    'arweave.net',
    'gateway.irys.xyz',
    'backpack.exchange',
    'media.stakewiz.com',
];
const LOGO_HOST_SUFFIXES = ['arweave.net', 'mainnet-1.datasprite-cdn.com'];
const LOGO_TYPES = ['image/png' => 'png', 'image/webp' => 'webp', 'image/jpeg' => 'jpg', 'image/gif' => 'gif'];
const LOGO_MAX_BYTES = 524288;
const LOGO_CACHE_TTL = 2592000;
const LOGO_CACHE_CAP = 20971520;
const LOGO_FALLBACK_MAX_AGE = 3600;
const LOGO_FAIL_TTL = 3600;
const LOGO_MAX_REDIRECTS = 3;

function logo_cache_dir(): string
{
    return rpc_cache_dir() . '/logos';
}

function logo_fail_file(string $mint): string
{
    return logo_cache_dir() . '/' . sha1($mint) . '.fail';
}

function logo_host_allowed(string $url): bool
{
    $parts = parse_url($url);
    if (!is_array($parts) || strtolower((string) ($parts['scheme'] ?? '')) !== 'https') {
        return false;
    }
    if (isset($parts['user']) || isset($parts['pass'])) {
        return false;
    }
    $host = strtolower((string) ($parts['host'] ?? ''));
    if ($host === '') {
        return false;
    }
    if (in_array($host, LOGO_HOSTS, true)) {
        return true;
    }
    foreach (LOGO_HOST_SUFFIXES as $suffix) {
        if ($host === $suffix || str_ends_with($host, '.' . $suffix)) {
            return true;
        }
    }
    return false;
}

function logo_http_once(string $url): ?array
{
    if (!logo_host_allowed($url)) {
        return null;
    }
    $handle = curl_init($url);
    $body = '';
    $tooBig = false;
    curl_setopt_array($handle, [
        CURLOPT_RETURNTRANSFER => false,
        CURLOPT_TIMEOUT => 8,
        CURLOPT_CONNECTTIMEOUT => 4,
        CURLOPT_USERAGENT => USER_AGENT,
        CURLOPT_FOLLOWLOCATION => false,
        CURLOPT_WRITEFUNCTION => static function ($ch, string $chunk) use (&$body, &$tooBig): int {
            if (strlen($body) + strlen($chunk) > LOGO_MAX_BYTES) {
                $tooBig = true;
                return 0;
            }
            $body .= $chunk;
            return strlen($chunk);
        },
    ]);
    curl_exec($handle);
    $errno = curl_errno($handle);
    $status = (int) curl_getinfo($handle, CURLINFO_RESPONSE_CODE);
    $mime = strtolower(trim(explode(';', (string) curl_getinfo($handle, CURLINFO_CONTENT_TYPE))[0]));
    $location = (string) curl_getinfo($handle, CURLINFO_REDIRECT_URL);
    if ($tooBig || $errno !== 0) {
        return null;
    }
    if (in_array($status, [301, 302, 303, 307, 308], true)) {
        return ['status' => $status, 'location' => $location, 'type' => '', 'body' => ''];
    }
    if ($status !== 200 || $body === '' || !isset(LOGO_TYPES[$mime]) || strlen($body) > LOGO_MAX_BYTES) {
        return null;
    }
    return ['status' => 200, 'type' => $mime, 'body' => $body, 'location' => ''];
}

/** Follow at most LOGO_MAX_REDIRECTS hops, validating every hop against the allowlist. */
function logo_fetch_follow(string $url, callable $once, int $maxRedirects = LOGO_MAX_REDIRECTS): ?array
{
    for ($hop = 0; $hop <= $maxRedirects; $hop++) {
        if (!logo_host_allowed($url)) {
            return null;
        }
        $reply = $once($url);
        if (!is_array($reply)) {
            return null;
        }
        $status = (int) ($reply['status'] ?? 0);
        if (in_array($status, [301, 302, 303, 307, 308], true)) {
            $next = (string) ($reply['location'] ?? '');
            if ($next === '' || !logo_host_allowed($next)) {
                return null;
            }
            $url = $next;
            continue;
        }
        if ($status !== 200) {
            return null;
        }
        $type = strtolower(trim(explode(';', (string) ($reply['type'] ?? ''))[0]));
        $body = (string) ($reply['body'] ?? '');
        if (!isset(LOGO_TYPES[$type]) || $body === '' || strlen($body) > LOGO_MAX_BYTES) {
            return null;
        }
        return ['type' => $type, 'body' => $body];
    }
    return null;
}

function logo_http(string $url): ?array
{
    return logo_fetch_follow($url, 'logo_http_once');
}

function logo_cache_prune(int $cap = LOGO_CACHE_CAP): void
{
    $dir = logo_cache_dir();
    if (!is_dir($dir)) {
        return;
    }
    $total = 0;
    $times = [];
    foreach (glob($dir . '/*') ?: [] as $file) {
        if (!is_file($file)) {
            continue;
        }
        $total += filesize($file);
        $times[$file] = filemtime($file);
    }
    if ($total < $cap) {
        return;
    }
    asort($times);
    foreach ($times as $file => $time) {
        if ($total < $cap) {
            break;
        }
        $size = filesize($file);
        unlink($file);
        $total -= $size;
    }
}

function logo_write_atomic(string $path, string $data): bool
{
    $tmp = @tempnam(dirname($path), '.logo-');
    if ($tmp === false) {
        return false;
    }
    $ok = @file_put_contents($tmp, $data) !== false && @rename($tmp, $path);
    if (!$ok && is_file($tmp)) {
        @unlink($tmp);
    }
    return $ok;
}

function logo_store(string $mint, string $type, string $body): void
{
    $dir = logo_cache_dir();
    if (!is_dir($dir)) {
        mkdir($dir, 0775, true);
    }
    $key = $dir . '/' . sha1($mint);
    if (logo_write_atomic($key . '.bin', $body) && logo_write_atomic($key . '.json', (string) json_encode(['type' => $type]))) {
        @unlink(logo_fail_file($mint));
    } else {
        @unlink($key . '.bin');
        @unlink($key . '.json');
        @touch(logo_fail_file($mint));
    }
    logo_cache_prune();
}

function logo_cached(string $mint): ?array
{
    $key = logo_cache_dir() . '/' . sha1($mint);
    if (!is_file($key . '.bin') || !is_file($key . '.json')) {
        return null;
    }
    if (time() - (int) filemtime($key . '.bin') >= LOGO_CACHE_TTL) {
        return null;
    }
    $side = json_decode((string) file_get_contents($key . '.json'), true);
    $type = is_array($side) ? (string) ($side['type'] ?? '') : '';
    if (!isset(LOGO_TYPES[$type])) {
        return null;
    }
    $body = (string) file_get_contents($key . '.bin');
    return $body === '' ? null : ['type' => $type, 'body' => $body];
}

function logo_monogram_svg(string $text): string
{
    $letter = $text === '' ? '?' : strtoupper(substr($text, 0, 1));
    $letter = htmlspecialchars($letter, ENT_QUOTES | ENT_XML1 | ENT_SUBSTITUTE, 'UTF-8');
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="24" height="24">'
        . '<rect width="24" height="24" rx="12" fill="#1c1e19"/>'
        . '<text x="12" y="16" text-anchor="middle" font-family="monospace" font-size="11" fill="#d8ff3e">' . $letter . '</text></svg>';
}

function logo_remote_cached(string $cacheKey, string $icon, string $fallbackText, ?callable $fetcher = null): array
{
    $fallback = static fn(string $text): array => [
        'type' => 'image/svg+xml',
        'body' => logo_monogram_svg($text),
        'max_age' => LOGO_FALLBACK_MAX_AGE,
    ];
    if (!logo_host_allowed($icon)) {
        return $fallback($fallbackText);
    }
    $cached = logo_cached($cacheKey);
    if ($cached !== null) {
        return ['type' => $cached['type'], 'body' => $cached['body'], 'max_age' => LOGO_CACHE_TTL];
    }
    $fail = logo_fail_file($cacheKey);
    if (is_file($fail) && time() - (int) filemtime($fail) < LOGO_FAIL_TTL) {
        return $fallback($fallbackText);
    }
    $fetcher = $fetcher ?? 'logo_http';
    $reply = $fetcher($icon);
    if (is_array($reply)) {
        $type = strtolower(trim(explode(';', (string) ($reply['type'] ?? ''))[0]));
        $body = (string) ($reply['body'] ?? '');
        if (isset(LOGO_TYPES[$type]) && $body !== '' && strlen($body) <= LOGO_MAX_BYTES) {
            logo_store($cacheKey, $type, $body);
            return ['type' => $type, 'body' => $body, 'max_age' => LOGO_CACHE_TTL];
        }
    }
    $dir = logo_cache_dir();
    if (!is_dir($dir)) {
        @mkdir($dir, 0775, true);
    }
    @touch($fail);
    return $fallback($fallbackText);
}

function logo_resolve(string $mint, ?callable $fetcher = null): array
{
    $fallback = static fn(string $text): array => [
        'type' => 'image/svg+xml',
        'body' => logo_monogram_svg($text),
        'max_age' => LOGO_FALLBACK_MAX_AGE,
    ];
    $length = strlen($mint);
    if (!sol_base58($mint) || $length < 32 || $length > 44) {
        return $fallback('?');
    }
    $meta = token_meta($mint);
    if ($meta === null) {
        return $fallback('?');
    }
    $icon = (string) ($meta['icon'] ?? '');
    $symbol = (string) ($meta['symbol'] ?? '');
    if ($icon === '') {
        return $fallback($symbol);
    }
    return logo_remote_cached($mint, $icon, $symbol, $fetcher);
}

function logo_resolve_validator(string $vote, ?callable $fetcher = null): array
{
    $fallback = static fn(string $text): array => [
        'type' => 'image/svg+xml',
        'body' => logo_monogram_svg($text),
        'max_age' => LOGO_FALLBACK_MAX_AGE,
    ];
    $length = strlen($vote);
    if (!sol_base58($vote) || $length < 32 || $length > 44) {
        return $fallback('?');
    }
    $meta = validator_meta($vote);
    if ($meta === null) {
        return $fallback('?');
    }
    $name = (string) ($meta['name'] ?? '');
    $image = (string) ($meta['image'] ?? '');
    if ($image === '') {
        return $fallback($name !== '' ? $name : '?');
    }
    return logo_remote_cached('validator-' . $vote, $image, $name !== '' ? $name : '?', $fetcher);
}
