<?php
declare(strict_types=1);

/** StakeWiz validator metadata (names, logos, locations, uptime), cached daily. */

const VALIDATORS_SOURCE = 'https://api.stakewiz.com/validators';
const VALIDATORS_TTL = 86400;
const VALIDATORS_FAIL_TTL = 300;

function validators_file(): string
{
    return rpc_cache_dir() . '/stakewiz.json';
}

function validators_fail_file(): string
{
    return rpc_cache_dir() . '/stakewiz.fail';
}

function validators_reset_cache(): void
{
    unset($GLOBALS['sx_validators']);
}

function validators_parse(string $raw): array
{
    $list = json_decode($raw, true);
    if (!is_array($list)) {
        return [];
    }
    $out = [];
    foreach ($list as $v) {
        if (!is_array($v)) {
            continue;
        }
        $vote = (string) ($v['vote_identity'] ?? '');
        if ($vote === '') {
            continue;
        }
        $out[$vote] = [
            'name' => (string) ($v['name'] ?? ''),
            'identity' => (string) ($v['identity'] ?? ''),
            'image' => (string) ($v['image'] ?? ''),
            'website' => (string) ($v['website'] ?? ''),
            'city' => (string) ($v['ip_city'] ?? ''),
            'country' => (string) ($v['ip_country'] ?? ''),
            'uptime' => isset($v['uptime']) && is_numeric($v['uptime']) ? (float) $v['uptime'] : null,
            'skip_rate' => isset($v['skip_rate']) && is_numeric($v['skip_rate']) ? (float) $v['skip_rate'] : null,
            'version' => (string) ($v['version'] ?? ''),
            'client' => (string) ($v['client'] ?? ''),
            'jito' => (bool) ($v['is_jito'] ?? false),
            'rank' => isset($v['rank']) ? (int) $v['rank'] : null,
            'lat' => is_numeric($v['ip_latitude'] ?? null) ? (float) $v['ip_latitude'] : null,
            'lon' => is_numeric($v['ip_longitude'] ?? null) ? (float) $v['ip_longitude'] : null,
        ];
    }
    return $out;
}

function validators_http(string $url): ?string
{
    $handle = curl_init($url);
    curl_setopt_array($handle, [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_TIMEOUT => 12,
        CURLOPT_CONNECTTIMEOUT => 5,
        CURLOPT_USERAGENT => USER_AGENT,
    ]);
    $raw = curl_exec($handle);
    $errno = curl_errno($handle);
    $status = (int) curl_getinfo($handle, CURLINFO_RESPONSE_CODE);
    return ($errno === 0 && $status === 200 && is_string($raw)) ? $raw : null;
}

function validators_index(?callable $fetcher = null): array
{
    if (isset($GLOBALS['sx_validators']) && is_array($GLOBALS['sx_validators'])) {
        return $GLOBALS['sx_validators'];
    }
    $file = validators_file();
    $fresh = static function () use ($file): ?array {
        if (!is_file($file) || time() - (int) filemtime($file) >= VALIDATORS_TTL) {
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
        return $GLOBALS['sx_validators'] = $saved;
    }
    $fail = validators_fail_file();
    if (is_file($fail) && time() - (int) filemtime($fail) < VALIDATORS_FAIL_TTL) {
        return $GLOBALS['sx_validators'] = $stale();
    }
    $dir = dirname($file);
    if (!is_dir($dir)) {
        @mkdir($dir, 0775, true);
    }
    $lock = @fopen($dir . '/stakewiz.lock', 'c');
    if ($lock === false) {
        return $GLOBALS['sx_validators'] = $stale();
    }
    if (!flock($lock, LOCK_EX | LOCK_NB)) {
        fclose($lock);
        return $GLOBALS['sx_validators'] = $stale();
    }
    try {
        $saved = $fresh();
        if ($saved !== null) {
            return $GLOBALS['sx_validators'] = $saved;
        }
        $fetcher = $fetcher ?? 'validators_http';
        $raw = $fetcher(VALIDATORS_SOURCE);
        $parsed = is_string($raw) ? validators_parse($raw) : [];
        if ($parsed !== []) {
            $tmp = @tempnam($dir, '.stakewiz-');
            if ($tmp !== false && @file_put_contents($tmp, (string) json_encode($parsed)) !== false && @rename($tmp, $file)) {
                @unlink($fail);
            } else {
                if ($tmp !== false && is_file($tmp)) {
                    @unlink($tmp);
                }
                @touch($fail);
            }
            return $GLOBALS['sx_validators'] = $parsed;
        }
        @touch($fail);
        return $GLOBALS['sx_validators'] = $stale();
    } finally {
        flock($lock, LOCK_UN);
        fclose($lock);
    }
}

function validator_meta(string $vote, ?callable $fetcher = null): ?array
{
    $index = validators_index($fetcher);
    return $index[$vote] ?? null;
}

/** Agave, Jito and Firedancer are the three client families that matter for decentralisation. */
function client_family(string $client): string
{
    $c = strtolower(trim($client));
    if ($c === '' || $c === 'unknown') {
        return 'Unknown';
    }
    if (str_contains($c, 'firedancer') || str_contains($c, 'frankendancer') || $c === 'firebam') {
        return 'Firedancer';
    }
    if (str_contains($c, 'jito')) {
        return 'Jito';
    }
    if (str_contains($c, 'agave')) {
        return 'Agave';
    }
    return 'Other';
}

/** Where history outlives a deploy: data/history in production, the temp cache in tests/local runs. */
function history_dir(): string
{
    $cache = rpc_cache_dir();
    if (str_starts_with($cache, sys_get_temp_dir())) {
        return $cache;
    }
    return dirname($cache) . '/history';
}

/** Append an hourly snapshot of the stake share held by each client family. */
function validator_client_history(array $clients, ?int $now = null): array
{
    $now ??= time();
    $dir = history_dir();
    if (!is_dir($dir)) {
        @mkdir($dir, 0775, true);
    }
    $file = $dir . '/clients.json';
    $list = is_file($file) ? json_decode((string) file_get_contents($file), true) : [];
    if (!is_array($list)) {
        $list = [];
    }
    $last = $list === [] ? null : $list[count($list) - 1];
    if (!is_array($last) || $now - (int) ($last['time'] ?? 0) >= 3600) {
        $shares = [];
        foreach ($clients as $client) {
            if (($client['share_pct'] ?? 0) > 0) {
                $shares[$client['name']] = $client['share_pct'];
            }
        }
        $list[] = ['time' => $now, 'shares' => $shares];
        $list = array_slice($list, -48);
        if (@file_put_contents($file, json_encode($list)) === false) {
            return [];
        }
    }
    return array_values(array_filter($list, fn($p) => is_array($p) && (int) ($p['time'] ?? 0) <= $now));
}

