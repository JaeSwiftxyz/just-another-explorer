<?php
declare(strict_types=1);

/** Jupiter verified token index, cached compactly on disk. */

const META_SOURCE = 'https://lite-api.jup.ag/tokens/v2/tag?query=verified';
const META_INDEX_TTL = 86400;
const META_FAIL_TTL = 300;

function meta_index_file(): string
{
    return rpc_cache_dir() . '/token-index.json';
}

function meta_fail_file(): string
{
    return rpc_cache_dir() . '/token-index.fail';
}

function meta_reset_cache(): void
{
    unset($GLOBALS['sx_meta_index']);
}

function meta_parse(string $raw): array
{
    $list = json_decode($raw, true);
    if (!is_array($list)) {
        return [];
    }
    $out = [];
    foreach ($list as $entry) {
        if (!is_array($entry)) {
            continue;
        }
        $id = $entry['id'] ?? null;
        $symbol = $entry['symbol'] ?? null;
        if (!is_string($id) || $id === '' || !is_string($symbol) || $symbol === '') {
            continue;
        }
        $out[$id] = [
            'symbol' => $symbol,
            'name' => is_string($entry['name'] ?? null) ? $entry['name'] : '',
            'icon' => is_string($entry['icon'] ?? null) ? $entry['icon'] : '',
        ];
    }
    return $out;
}

function meta_http(string $url): ?string
{
    $handle = curl_init($url);
    curl_setopt_array($handle, [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_TIMEOUT => 10,
        CURLOPT_CONNECTTIMEOUT => 5,
        CURLOPT_USERAGENT => USER_AGENT,
    ]);
    $raw = curl_exec($handle);
    $errno = curl_errno($handle);
    $status = (int) curl_getinfo($handle, CURLINFO_RESPONSE_CODE);
    return ($errno === 0 && $status === 200 && is_string($raw)) ? $raw : null;
}

function meta_fetch_index(?callable $fetcher = null): array
{
    if (isset($GLOBALS['sx_meta_index']) && is_array($GLOBALS['sx_meta_index'])) {
        return $GLOBALS['sx_meta_index'];
    }

    $file = meta_index_file();
    $fresh = static function () use ($file): ?array {
        if (!is_file($file) || time() - (int) filemtime($file) >= META_INDEX_TTL) {
            return null;
        }
        $saved = json_decode((string) file_get_contents($file), true);
        return is_array($saved) ? $saved : null;
    };
    $stale = static function () use ($file): array {
        if (!is_file($file)) {
            return [];
        }
        $raw = json_decode((string) file_get_contents($file), true);
        return is_array($raw) ? $raw : [];
    };

    $saved = $fresh();
    if ($saved !== null) {
        return $GLOBALS['sx_meta_index'] = $saved;
    }

    $fail = meta_fail_file();
    if (is_file($fail) && time() - (int) filemtime($fail) < META_FAIL_TTL) {
        return $GLOBALS['sx_meta_index'] = $stale();
    }

    $dir = dirname($file);
    if (!is_dir($dir)) {
        @mkdir($dir, 0775, true);
    }
    $lock = @fopen($dir . '/token-index.lock', 'c');
    if ($lock === false) {
        return $GLOBALS['sx_meta_index'] = $stale();
    }
    if (!flock($lock, LOCK_EX | LOCK_NB)) {
        fclose($lock);
        return $GLOBALS['sx_meta_index'] = $stale();
    }

    try {
        $saved = $fresh();
        if ($saved !== null) {
            return $GLOBALS['sx_meta_index'] = $saved;
        }
        $fetcher = $fetcher ?? 'meta_http';
        $raw = $fetcher(META_SOURCE);
        $parsed = is_string($raw) ? meta_parse($raw) : [];
        if ($parsed !== []) {
            $tmp = @tempnam($dir, '.token-index-');
            if ($tmp !== false && @file_put_contents($tmp, (string) json_encode($parsed)) !== false && @rename($tmp, $file)) {
                @unlink($fail);
            } else {
                if ($tmp !== false && is_file($tmp)) {
                    @unlink($tmp);
                }
                @touch($fail);
            }
            return $GLOBALS['sx_meta_index'] = $parsed;
        }
        @touch($fail);
        return $GLOBALS['sx_meta_index'] = $stale();
    } finally {
        flock($lock, LOCK_UN);
        fclose($lock);
    }
}

function token_meta(string $mint, ?callable $fetcher = null): ?array
{
    $index = meta_fetch_index($fetcher);
    return $index[$mint] ?? null;
}
