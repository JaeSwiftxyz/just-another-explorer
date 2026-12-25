<?php
declare(strict_types=1);

/** Per-IP token buckets persisted next to the cache, so PHP-FPM workers share them. */

const LIMITS = [
    'lookup' => ['rate' => 30.0, 'burst' => 30, 'window' => 60],
    'live' => ['rate' => 1200.0, 'burst' => 40, 'window' => 3600],
    'pnl' => ['rate' => 12.0, 'burst' => 12, 'window' => 3600],
    'links' => ['rate' => 6.0, 'burst' => 6, 'window' => 3600],
    'precheck' => ['rate' => 60.0, 'burst' => 20, 'window' => 3600],
    'alerts' => ['rate' => 120.0, 'burst' => 40, 'window' => 3600],
    'positions' => ['rate' => 360.0, 'burst' => 30, 'window' => 3600],
    'nfts' => ['rate' => 20.0, 'burst' => 20, 'window' => 3600],
    'swap' => ['rate' => 60.0, 'burst' => 60, 'window' => 60],
    'story' => ['rate' => 10.0, 'burst' => 10, 'window' => 3600],
    'trail' => ['rate' => 30.0, 'burst' => 30, 'window' => 3600],
    'recap' => ['rate' => 6.0, 'burst' => 6, 'window' => 3600],
    'explain' => ['rate' => 12.0, 'burst' => 12, 'window' => 3600],
    'ask' => ['rate' => 40.0, 'burst' => 12, 'window' => 3600],
    'at' => ['rate' => 40.0, 'burst' => 15, 'window' => 3600],
    // a full download reads 100 pages
    'past' => ['rate' => 240.0, 'burst' => 120, 'window' => 3600],
    'stake' => ['rate' => 120.0, 'burst' => 30, 'window' => 3600],
    'trace' => ['rate' => 12.0, 'burst' => 8, 'window' => 3600],
    'life' => ['rate' => 30.0, 'burst' => 15, 'window' => 3600],
    // reading a whole wallet costs node credits, so there is also one shared bucket for everybody
    'lap' => ['rate' => 20.0, 'burst' => 20, 'window' => 3600],
    'lap-all' => ['rate' => 60.0, 'burst' => 60, 'window' => 3600],
    'portfolio' => ['rate' => 30.0, 'burst' => 20, 'window' => 3600],
];

function limits_file(string $bucket, string $ip): string
{
    return rpc_cache_dir() . '/limit-' . $bucket . '-' . sha1($ip) . '.json';
}

function limits_take(string $bucket, string $ip, ?int $now = null): array
{
    $rule = LIMITS[$bucket] ?? LIMITS['lookup'];
    $now = $now ?? time();
    $file = limits_file($bucket, $ip);
    $lockDir = dirname($file);
    if (!is_dir($lockDir)) {
        mkdir($lockDir, 0775, true);
    }
    $lock = fopen($file . '.lock', 'c');
    if ($lock === false || !flock($lock, LOCK_EX)) {
        return ['allowed' => true, 'retry_after' => 0];
    }
    $state = ['tokens' => (float) $rule['burst'], 'last' => $now];
    if (is_file($file)) {
        $saved = json_decode((string) file_get_contents($file), true);
        if (is_array($saved) && isset($saved['tokens'], $saved['last'])) {
            $state = $saved;
        }
    }

    $elapsed = max(0, $now - (int) $state['last']);
    $refill = $elapsed * $rule['rate'] / $rule['window'];
    $tokens = min((float) $rule['burst'], (float) $state['tokens'] + $refill);
    $state['last'] = $now;

    if ($tokens < 1.0) {
        $state['tokens'] = $tokens;
        @file_put_contents($file, json_encode($state));
        flock($lock, LOCK_UN);
        fclose($lock);
        $wait = (int) ceil((1.0 - $tokens) * $rule['window'] / $rule['rate']);
        return ['allowed' => false, 'retry_after' => max(1, $wait)];
    }

    $state['tokens'] = $tokens - 1.0;
    file_put_contents($file, json_encode($state));
    flock($lock, LOCK_UN);
    fclose($lock);
    return ['allowed' => true, 'retry_after' => 0];
}
