<?php
declare(strict_types=1);

/** Open leveraged positions a wallet holds: 1000x (formerly YOLO) read from its on-chain position accounts, Jupiter Perps from its public positions API. */

const PERPS_1000X = 'yoLovHV5eT4DNPMG2Bu1NLmq8nVygEAPrNT1Rx6vWFA';
const PERPS_JUP = 'PERPHjGBqRHArX4DySjwM6UJHiR3sWAatqfdBS2qQJu';
const PERPS_VENUES = [PERPS_1000X => '1000x (formerly YOLO)', PERPS_JUP => 'Jupiter Perps'];
const PERPS_GUM = 'gumhFpP3saWX8arwLx4peMZ6kBBXXbL7RWVuMtCjedY';
const PERPS_GUM_PAYOUT = 'BankK1Y7HK6ZYmPorzAuUNk1TbJixDFQnqfWnP7HNmFZ';
const JUPUSD_MINT = 'JuprjznTrTSp2UFa3ZBUFgwdAmtZCq4MQCwysN55USD';
const PERPS_CACHE_S = 10; // short: perps PnL moves with the market, but venues rate limit us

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

function api_positions(string $id, string $ip, ?callable $rpc = null, ?callable $perpsApi = null, ?callable $gumApi = null, ?int $now = null): array
{
    if (sol_detect($id)['type'] !== 'address' || !sol_base58($id)) {
        return api_error(400, 'unknown');
    }
    $file = rpc_cache_dir() . '/positions-' . sha1($id) . '.json';
    if ($now === null && is_file($file) && time() - (int) filemtime($file) < PERPS_CACHE_S) {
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
    $venueUsd = ['1000x' => 0.0, 'jup' => 0.0, 'gum' => 0.0];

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
            $venueUsd['1000x'] += $p['margin'] / 1e6;
            $positions[] = ['venue' => '1000x', 'market' => $symbol, 'side' => $p['side'], 'leverage' => $p['leverage'], 'notional_usd' => round($p['notional'] / 1e6, 2), 'collateral_usd' => round($p['margin'] / 1e6, 2), 'entry_price' => round($p['entry'] / 1e12, 6), 'pnl_usd' => null, 'time' => (int) $p['time'], 'key' => $p['key']];
        }
    }

    // Jupiter Perps: its public positions API (open positions only)
    $perpsApi ??= fn(string $url) => api_jup_get($url, PERPS_CACHE_S);
    $jup = perps_venue('jup', $id, fn() => $perpsApi('https://perps-api.jup.ag/v1/positions?walletAddress=' . rawurlencode($id)), fn($d) => is_array($d['dataList'] ?? null), $now);
    foreach (($jup['dataList'] ?? []) as $row) {
        if (!is_array($row)) {
            continue;
        }
        // real field names: marketMint, sizeUsdDelta (micro USD), collateralUsd (micro USD), entryPrice, pnlAfterFeesUsd
        $mint = (string) ($row['marketMint'] ?? '');
        $symbol = $mint === SOL_MINT ? 'SOL' : ($mint !== '' ? ((token_meta($mint)['symbol'] ?? '') ?: substr($mint, 0, 6)) : (string) ($row['asset'] ?? '?'));
        $micro = fn($v) => is_numeric($v) ? round((float) $v / 1e6, 2) : null;
        $value = is_numeric($row['value'] ?? null) ? (float) $row['value'] : (($micro($row['collateralUsd'] ?? null) ?? 0) + (is_numeric($row['pnlAfterFeesUsd'] ?? null) ? (float) $row['pnlAfterFeesUsd'] : 0));
        $venueUsd['jup'] += $value;
        $positions[] = ['venue' => 'Jupiter Perps', 'market' => $symbol, 'side' => strtolower((string) ($row['side'] ?? '')), 'leverage' => is_numeric($row['leverage'] ?? null) ? round((float) $row['leverage'], 1) : null, 'notional_usd' => $micro($row['sizeUsdDelta'] ?? null), 'collateral_usd' => $micro($row['collateralUsd'] ?? null), 'entry_price' => is_numeric($row['entryPrice'] ?? null) ? (float) $row['entryPrice'] : null, 'pnl_usd' => is_numeric($row['pnlAfterFeesUsd'] ?? null) ? round((float) $row['pnlAfterFeesUsd'], 2) : null, 'mark_price' => perps_price($row['markPrice'] ?? null), 'liq_price' => perps_price($row['liquidationPrice'] ?? null), 'time' => (int) ($row['updatedTime'] ?? $row['createdTime'] ?? 0), 'key' => (string) ($row['positionPubkey'] ?? '')];
    }

    // GUM: the orderbook engine behind Jupiter Perps Beta markets (JUP, HYPE, ZEC, stocks and more)
    $gumApi ??= fn(string $url) => api_jup_get($url, PERPS_CACHE_S);
    $gum = perps_venue('gum', $id, fn() => $gumApi('https://api.gum.ag/app/v1/perps/accounts/' . rawurlencode($id)), fn($d) => is_array($d['subaccounts'] ?? null), $now);
    foreach (($gum['subaccounts'] ?? []) as $sub) {
        // account value is the whole isolated account: free balance, margin and open PnL
        $venueUsd['gum'] += (float) ($sub['accountValueUsd'] ?? 0);
        foreach (($sub['positions'] ?? []) as $row) {
            $size = (float) ($row['size'] ?? 0);
            $mark = (float) ($row['markPrice'] ?? 0);
            $margin = (float) ($row['margin'] ?? 0);
            $positions[] = ['venue' => 'GUM (Jupiter Beta)', 'market' => (string) ($row['symbol'] ?? '?'), 'side' => strtolower((string) ($row['side'] ?? '')), 'leverage' => is_numeric($row['selectedLeverage'] ?? null) ? (float) $row['selectedLeverage'] : ($margin > 0 ? round($size * $mark / $margin, 1) : null), 'notional_usd' => round($size * $mark, 2), 'collateral_usd' => round($margin, 2), 'entry_price' => is_numeric($row['avgEntryPrice'] ?? null) ? (float) $row['avgEntryPrice'] : null, 'pnl_usd' => is_numeric($row['unrealizedPnl'] ?? null) ? round((float) $row['unrealizedPnl'], 2) : null, 'mark_price' => perps_price($row['markPrice'] ?? null), 'liq_price' => perps_price($row['liquidationPrice'] ?? null), 'time' => 0, 'key' => (string) ($sub['pubkey'] ?? '')];
        }
    }
    $errors = ['1000x' => ($accounts['error'] ?? null) !== null, 'perps' => !is_array($jup), 'gum' => !is_array($gum)];
    $body = ['positions' => $positions, 'perps_value_usd' => round(array_sum($venueUsd), 2), 'venue_usd' => $venueUsd, 'errors' => $errors];
    // never cache a failure: the next visit should retry the venue straight away
    if ($now === null && !in_array(true, $errors, true)) {
        file_put_contents($file, json_encode($body));
    }
    return api_ok_body($body);
}

function perps_price(mixed $value): ?float
{
    return is_numeric($value) && (float) $value > 0 ? (float) $value : null;
}

/** Which perps venue a parsed transaction touched, if any. */
function perps_venue_of(array $tx): ?string
{
    foreach ($tx['instructions'] ?? [] as $ix) {
        $venue = [PERPS_1000X => '1000x', PERPS_JUP => 'jup', PERPS_GUM => 'gum', PERPS_GUM_PAYOUT => 'gum'][$ix['programId'] ?? ''] ?? null;
        if ($venue !== null) {
            return $venue;
        }
    }
    return null;
}

/**
 * A rough balance for one venue before the first step and after each one, oldest first, worked back from what is
 * there now. $moves is what each step added to the wallet in dollars, so a deposit is negative.
 */
function perps_levels(array $moves, float $now): array
{
    $levels = [];
    for ($i = count($moves) - 1, $value = $now; $i >= 0; $i--) {
        $levels[$i + 1] = $value;
        $value = max(0.0, $value + $moves[$i]);
    }
    $levels[0] = $value;
    ksort($levels);
    // starting with a deposit means it was empty before, so what is left at the start is profit made later
    $steps = array_values(array_filter($moves));
    if ($steps !== [] && $steps[0] < 0) {
        $low = $levels[0];
        foreach ($levels as $i => $level) {
            $low = min($low, $level);
            $levels[$i] = $level - $low;
        }
    }
    return $levels;
}

/** Base58 of raw bytes, for reading a mint address out of an account. */
function perps_b58(string $bytes): string
{
    $alphabet = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
    $digits = [];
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

/**
 * Profit or loss of a 1000x trade that this transaction closed: the JupUSD paid out here minus what the
 * same position cost to open in its previous transaction (valued at that time's prices). Null if unclear.
 */
function perps_1000x_pnl(array $result, callable $rpc, ?callable $prices = null): ?array
{
    $meta = $result['meta'] ?? [];
    if (($meta['err'] ?? null) !== null) {
        return null;
    }
    // the wallet that got JupUSD out of this close
    $wallet = '';
    $payout = 0.0;
    foreach ($meta['postTokenBalances'] ?? [] as $b) {
        if (($b['mint'] ?? '') === JUPUSD_MINT && ($b['owner'] ?? '') !== '') {
            $idx = $b['accountIndex'] ?? -1;
            $pre = 0.0;
            foreach ($meta['preTokenBalances'] ?? [] as $pb) {
                if (($pb['accountIndex'] ?? -2) === $idx && ($pb['mint'] ?? '') === JUPUSD_MINT) {
                    $pre = (float) ($pb['uiTokenAmount']['uiAmountString'] ?? 0);
                }
            }
            $gain = (float) ($b['uiTokenAmount']['uiAmountString'] ?? 0) - $pre;
            if ($gain > 0) {
                $wallet = (string) $b['owner'];
                $payout += $gain;
            }
        }
    }
    if ($wallet === '' || $payout <= 0) {
        return null;
    }
    $keys = [];
    foreach ($result['transaction']['message']['accountKeys'] ?? [] as $k) {
        $keys[] = is_array($k) ? (string) ($k['pubkey'] ?? '') : (string) $k;
    }
    $found = $rpc('getMultipleAccounts', [$keys, ['encoding' => 'base64']], 300);
    $positionKey = null;
    foreach (($found['result']['value'] ?? []) as $i => $v) {
        if (is_array($v) && ($v['owner'] ?? '') === PERPS_1000X) {
            $data = base64_decode((string) ($v['data'][0] ?? ''), true);
            if (is_string($data) && strlen($data) === 120 && str_starts_with($data, "\xaa\xbc\x8f\xe4")) {
                $positionKey = $keys[$i] ?? null;
                break;
            }
        }
    }
    if ($positionKey === null) {
        return null;
    }
    $current = (string) ($result['transaction']['signatures'][0] ?? '');
    $sigs = $rpc('getSignaturesForAddress', [$positionKey, ['limit' => 5]], 300);
    $openSig = null;
    foreach (($sigs['result'] ?? []) as $s) {
        $sig = (string) ($s['signature'] ?? '');
        if ($sig !== '' && $sig !== $current) {
            $openSig = $sig;
            break;
        }
    }
    if ($openSig === null) {
        return null;
    }
    $open = $rpc('getTransaction', [$openSig, ['maxSupportedTransactionVersion' => 1, 'encoding' => 'jsonParsed']], TTL_TX * 30);
    $openResult = $open['result'] ?? null;
    if (!is_array($openResult)) {
        return null;
    }
    $oMeta = $openResult['meta'] ?? [];
    $oMsg = $openResult['transaction']['message'] ?? [];
    $oKeys = [];
    foreach ($oMsg['accountKeys'] ?? [] as $k) {
        $oKeys[] = is_array($k) ? (string) ($k['pubkey'] ?? '') : (string) $k;
    }
    $pre = $post = [];
    foreach (['preTokenBalances' => 'pre', 'postTokenBalances' => 'post'] as $field => $which) {
        foreach ($oMeta[$field] ?? [] as $b) {
            if (($b['owner'] ?? '') === $wallet) {
                ${$which}[$b['accountIndex']] = ['mint' => (string) $b['mint'], 'amt' => (float) ($b['uiTokenAmount']['uiAmountString'] ?? 0)];
            }
        }
    }
    $outs = [];
    foreach (array_unique(array_merge(array_keys($pre), array_keys($post))) as $idx) {
        $mint = (string) ($post[$idx]['mint'] ?? $pre[$idx]['mint'] ?? '');
        $delta = ($post[$idx]['amt'] ?? 0.0) - ($pre[$idx]['amt'] ?? 0.0);
        if ($mint !== '' && $delta < 0) {
            $outs[$mint] = ($outs[$mint] ?? 0.0) + abs($delta);
        }
    }
    $solPaid = 0.0;
    if (($oKeys[0] ?? '') === $wallet) {
        $spent = ((int) ($oMeta['preBalances'][0] ?? 0) - (int) ($oMeta['postBalances'][0] ?? 0) - (int) ($oMeta['fee'] ?? 0)) / 1e9;
        if ($spent > 0) {
            $solPaid = $spent;
        }
    }
    $mints = array_values(array_unique(array_merge(array_keys($outs), $solPaid > 0 ? [SOL_MINT] : [])));
    if ($mints === []) {
        return null;
    }
    $then = api_prices_at(isset($openResult['blockTime']) ? (int) $openResult['blockTime'] : null, $mints, $prices);
    $paid = 0.0;
    foreach ($outs as $mint => $amount) {
        $price = $then[$mint] ?? ((string) $mint === JUPUSD_MINT ? 1.0 : null);
        if ($price === null) {
            return null;
        }
        $paid += $amount * $price;
    }
    if ($solPaid > 0) {
        $price = $then[SOL_MINT] ?? null;
        if ($price === null) {
            return null;
        }
        $paid += $solPaid * $price;
    }
    if ($paid <= 0) {
        return null;
    }
    return ['usd' => round($payout - $paid, 2), 'pct' => round(($payout - $paid) / $paid * 100, 1)];
}

/**
 * A perps venue API answer, cached briefly and falling back to the last good answer when the
 * venue is down or rate limiting (GUM allows 120 requests a minute per IP, shared across users).
 */
function perps_venue(string $name, string $key, callable $fetch, callable $ok, ?int $now = null): ?array
{
    $file = rpc_cache_dir() . '/perps-' . $name . '-' . sha1($key) . '.json';
    $saved = is_file($file) ? json_decode((string) file_get_contents($file), true) : null;
    $saved = is_array($saved) && is_array($saved['data'] ?? null) ? $saved : null;
    $clock = $now ?? time();
    if ($saved !== null && $clock - (int) ($saved['time'] ?? 0) < PERPS_CACHE_S) {
        return $saved['data'];
    }
    $data = $fetch();
    if (is_array($data) && $ok($data)) {
        file_put_contents($file, json_encode(['time' => $clock, 'data' => $data]));
        return $data;
    }
    return $saved['data'] ?? null;
}
