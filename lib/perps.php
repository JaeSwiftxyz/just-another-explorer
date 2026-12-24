<?php
declare(strict_types=1);

/** Open leveraged positions a wallet holds: 1000x (formerly YOLO) read from its on-chain position accounts, Jupiter Perps from its public positions API. */

const PERPS_1000X = 'yoLovHV5eT4DNPMG2Bu1NLmq8nVygEAPrNT1Rx6vWFA';
const PERPS_JUP = 'PERPHjGBqRHArX4DySjwM6UJHiR3sWAatqfdBS2qQju';
const PERPS_VENUES = [PERPS_1000X => '1000x (formerly YOLO)', PERPS_JUP => 'Jupiter Perps'];

/** The perps trade a transaction opened, closed or liquidated, read from the program's own instruction logs. */
function tx_perps(array $logs): ?array
{
    $program = '';
    foreach ($logs as $line) {
        $line = (string) $line;
        if (preg_match('/^Program ([1-9A-HJ-NP-Za-km-z]+) invoke \[\d+\]/', $line, $m)) {
            $program = $m[1];
            continue;
        }
        if (!isset(PERPS_VENUES[$program]) || !preg_match('/^Program log: Instruction: (\w+)/', $line, $m)) {
            continue;
        }
        $ix = strtolower($m[1]);
        if (str_contains($ix, 'liquidat')) {
            $action = 'liquidated';
        } elseif (str_contains($ix, 'close') || str_contains($ix, 'decrease') || str_contains($ix, 'settle')) {
            $action = 'closed';
        } elseif (str_contains($ix, 'open') || str_contains($ix, 'increase')) {
            $action = 'opened';
        } elseif (str_contains($ix, 'trigger') || str_contains($ix, 'timer')) {
            $action = 'trigger';
        } else {
            continue;
        }
        return ['venue' => PERPS_VENUES[$program], 'key' => $program === PERPS_1000X ? '1000x' : 'Jupiter Perps', 'action' => $action, 'instruction' => $m[1]];
    }
    return null;
}

/** The bit of a 1000x position account we need, or null if it is closed or too short. */
function perps_1000x_position(string $raw, string $key): ?array
{
    if (strlen($raw) < 115 || ord($raw[114]) !== 1) {
        return null;
    }
    $margin = unpack('P', substr($raw, 81, 8))[1];
    $notional = unpack('P', substr($raw, 89, 8))[1];
    $entry = unpack('P', substr($raw, 97, 8))[1];
    $updated = unpack('P', substr($raw, 105, 8))[1];
    return [
        'venue' => '1000x', 'side' => ord($raw[80]) === 1 ? 'long' : 'short', 'market_mint' => '',
        'market_key' => bin2hex(substr($raw, 40, 32)), 'margin' => $margin, 'notional' => $notional, 'entry' => $entry,
        'leverage' => $margin > 0 ? round($notional / $margin, 1) : null, 'time' => $updated, 'key' => $key,
    ];
}

function api_positions(string $id, string $ip, ?callable $rpc = null, ?callable $perpsApi = null, ?int $now = null): array
{
    if (sol_detect($id)['type'] !== 'address' || !sol_base58($id)) {
        return api_error(400, 'unknown');
    }
    $file = rpc_cache_dir() . '/positions-' . sha1($id) . '.json';
    if ($now === null && is_file($file) && time() - (int) filemtime($file) < 60) {
        $saved = json_decode((string) file_get_contents($file), true);
        if (is_array($saved)) {
            return api_ok_body($saved);
        }
    }
    if (!limits_take('positions', $ip)['allowed']) {
        return api_error(429, 'rate-limited');
    }
    $rpc = api_rpc($rpc);
    $positions = [];

    // 1000x: position accounts owned by this wallet that are still open
    $accounts = $rpc('getProgramAccounts', [PERPS_1000X, ['encoding' => 'base64', 'filters' => [['memcmp' => ['offset' => 8, 'bytes' => $id]], ['memcmp' => ['offset' => 114, 'bytes' => '2']]]]], 60);
    $open = [];
    foreach (($accounts['error'] ?? null) === null ? ($accounts['result'] ?? []) : [] as $entry) {
        $raw = base64_decode((string) ($entry['account']['data'][0] ?? ''), true);
        $position = is_string($raw) ? perps_1000x_position($raw, (string) ($entry['pubkey'] ?? '')) : null;
        if ($position !== null) {
            $open[perps_b58(substr($raw, 40, 32))] = $position;
        }
    }
    if ($open !== []) {
        // each market account names its token, which gives the symbol shown on the trade
        $found = $rpc('getMultipleAccounts', [array_keys($open), ['encoding' => 'base64']], 60);
        foreach (($found['result']['value'] ?? []) as $i => $value) {
            $raw = base64_decode((string) ($value['data'][0] ?? ''), true);
            $market = array_keys($open)[$i] ?? null;
            if ($market === null || !is_string($raw) || strlen($raw) < 40) {
                continue;
            }
            $mint = perps_b58(substr($raw, 8, 32));
            $p = $open[$market];
            $symbol = (token_meta($mint)['symbol'] ?? '') ?: substr($mint, 0, 6);
            $positions[] = ['venue' => '1000x', 'market' => $symbol, 'side' => $p['side'], 'leverage' => $p['leverage'], 'notional_usd' => round($p['notional'] / 1e6, 2), 'collateral_usd' => round($p['margin'] / 1e6, 2), 'entry_price' => round($p['entry'] / 1e12, 6), 'pnl_usd' => null, 'time' => (int) $p['time'], 'key' => $p['key']];
        }
    }

    // Jupiter Perps: its public positions API (open positions only)
    $perpsApi ??= fn(string $url) => api_jup_get($url, 30);
    $jup = $perpsApi('https://perps-api.jup.ag/v1/positions?walletAddress=' . rawurlencode($id));
    foreach (($jup['dataList'] ?? []) as $row) {
        if (!is_array($row)) {
            continue;
        }
        $usd = fn($v) => is_numeric($v) ? round((float) $v / 1e6, 2) : null;
        $positions[] = ['venue' => 'Jupiter Perps', 'market' => (string) ($row['asset'] ?? '?'), 'side' => strtolower((string) ($row['side'] ?? '')), 'leverage' => is_numeric($row['leverage'] ?? null) ? round((float) $row['leverage'], 1) : null, 'notional_usd' => $usd($row['sizeUsd'] ?? null), 'collateral_usd' => $usd($row['collateralUsd'] ?? null), 'entry_price' => is_numeric($row['entryPriceUsd'] ?? null) ? round((float) $row['entryPriceUsd'] / 1e6, 6) : null, 'pnl_usd' => $usd($row['pnlAfterFeesUsd'] ?? null), 'time' => (int) ($row['updatedTime'] ?? $row['createdTime'] ?? 0), 'key' => (string) ($row['positionPubkey'] ?? '')];
    }
    $body = ['positions' => $positions, 'errors' => ['1000x' => ($accounts['error'] ?? null) !== null, 'perps' => !is_array($jup)]];
    if ($now === null) {
        file_put_contents($file, json_encode($body));
    }
    return api_ok_body($body);
}

/** Base58 of raw bytes, for reading a mint address out of an account. */
function perps_b58(string $bytes): string
{
    $alphabet = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
    $digits = [0];
    foreach (str_split($bytes) as $ch) {
        $carry = ord($ch);
        foreach ($digits as $i => $d) {
            $carry += $d << 8;
            $digits[$i] = $carry % 58;
            $carry = intdiv($carry, 58);
        }
        while ($carry > 0) {
            $digits[] = $carry % 58;
            $carry = intdiv($carry, 58);
        }
    }
    $out = '';
    for ($i = count($digits) - 1; $i >= 0; $i--) {
        $out .= $alphabet[$digits[$i]];
    }
    for ($i = 0; $i < strlen($bytes) && $bytes[$i] === "\0"; $i++) {
        $out = '1' . $out;
    }
    return $out;
}
