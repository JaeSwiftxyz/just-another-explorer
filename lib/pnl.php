<?php
declare(strict_types=1);

/** Profit and loss per token and the year in review, both from the keyed node's parsed history. */

// what people pay with: a trade is valued by its SOL or dollar side
const PNL_DOLLARS = ['EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v', 'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB', JUPUSD_MINT];
const PNL_PAGES = 4;
const YEAR_SIG_PAGES = 10;
const YEAR_PAGES = 5;

/** What each successful transaction added to and took from the wallet, oldest first. Rent and fees are left out. */
function wallet_trades(array $txs, string $id): array
{
    $trades = [];
    foreach (array_reverse($txs) as $tx) {
        if (($tx['transactionError'] ?? null) !== null) {
            continue;
        }
        $lamports = ($tx['feePayer'] ?? '') === $id ? (int) ($tx['fee'] ?? 0) : 0;
        $net = [];
        foreach ($tx['accountData'] ?? [] as $account) {
            if (($account['account'] ?? '') === $id) {
                $lamports += (int) ($account['nativeBalanceChange'] ?? 0);
            }
            foreach ($account['tokenBalanceChanges'] ?? [] as $change) {
                if (($change['userAccount'] ?? '') === $id) {
                    $mint = (string) ($change['mint'] ?? '');
                    $net[$mint] = ($net[$mint] ?? 0.0) + (float) ($change['rawTokenAmount']['tokenAmount'] ?? 0) / 10 ** (int) ($change['rawTokenAmount']['decimals'] ?? 0);
                }
            }
        }
        $net[SOL_MINT] = ($net[SOL_MINT] ?? 0.0) + $lamports / 1e9;
        if (abs($net[SOL_MINT]) < SOL_DUST_LAMPORTS / 1e9) {
            unset($net[SOL_MINT]);
        }
        $trades[] = [
            't' => (int) ($tx['timestamp'] ?? 0),
            'signature' => (string) ($tx['signature'] ?? ''),
            'in' => array_filter($net, fn($a) => $a > 1e-9),
            'out' => array_map('abs', array_filter($net, fn($a) => $a < -1e-9)),
        ];
    }
    return $trades;
}

/** Past prices for many moments at once. $need is mint => list of times. */
function prices_at_times(array $need, ?callable $http = null): array
{
    $http ??= fn(string $url) => api_jup_get($url, TTL_TX);
    $out = [];
    foreach ($need as $mint => $times) {
        foreach (array_chunk(array_values(array_unique($times)), 100) as $chunk) {
            $data = $http('https://coins.llama.fi/batchHistorical?searchWidth=4h&coins=' . rawurlencode((string) json_encode(['solana:' . $mint => $chunk])));
            foreach ($data['coins']['solana:' . $mint]['prices'] ?? [] as $row) {
                $out[$mint][(int) $row['timestamp']] = (float) $row['price'];
            }
        }
    }
    return $out;
}

function price_near(array $prices, string $mint, int $time): ?float
{
    if (in_array($mint, PNL_DOLLARS, true)) {
        return 1.0;
    }
    $best = null;
    foreach ($prices[$mint] ?? [] as $t => $price) {
        if (abs($t - $time) <= 4 * 3600 && ($best === null || abs($t - $time) < abs($best[0] - $time))) {
            $best = [$t, $price];
        }
    }
    return $best[1] ?? null;
}

/**
 * Average-cost profit and loss per token. Only units bought in the trades we can see have a known cost;
 * anything sold beyond those, or received for nothing, is flagged instead of guessed.
 * $sales collects every single sale, with the share of it whose cost is known.
 */
function pnl_book(array $trades, array $prices, array &$sales = []): array
{
    $quote = fn($mint) => $mint === SOL_MINT || in_array($mint, PNL_DOLLARS, true);
    $usd = function (array $side, int $t) use ($prices): ?float {
        $sum = 0.0;
        foreach ($side as $mint => $amount) {
            $price = price_near($prices, (string) $mint, $t);
            if ($price === null) {
                return null;
            }
            $sum += $amount * $price;
        }
        return $sum;
    };
    $book = $since = [];
    foreach ($trades as $trade) {
        $tokens = [];
        foreach (['in', 'out'] as $side) {
            $tokens[$side] = array_filter($trade[$side], fn($mint) => !$quote($mint), ARRAY_FILTER_USE_KEY);
            foreach ($tokens[$side] as $mint => $_) {
                $book[$mint] ??= ['units' => 0.0, 'cost' => 0.0, 'spent' => 0.0, 'realized' => 0.0, 'trades' => 0, 'partial' => false];
            }
        }
        $isTrade = $trade['in'] !== [] && $trade['out'] !== [];
        // the side paid in SOL or dollars is worth exactly what it says; a token side needs a market price
        $value = null;
        if ($isTrade) {
            $order = $tokens['out'] === [] || $tokens['in'] !== [] ? ['out', 'in'] : ['in', 'out'];
            $value = $usd($trade[$order[0]], $trade['t']) ?? $usd($trade[$order[1]], $trade['t']);
        }
        foreach (['in', 'out'] as $side) {
            $money = $value === null || count($tokens[$side]) !== 1 ? null : max(0.0, $value - (float) $usd(array_diff_key($trade[$side], $tokens[$side]), $trade['t']));
            foreach ($tokens[$side] as $mint => $amount) {
                $row = &$book[$mint];
                $row['trades'] += $isTrade ? 1 : 0;
                if ($side === 'in') {
                    if ($money === null) {
                        $row['partial'] = true;
                    } else {
                        // a position starts when the first units arrive after it was empty
                        $since[$mint] = $row['units'] > $amount * 1e-6 ? $since[$mint] : $trade['t'];
                        $row['units'] += $amount;
                        $row['cost'] += $money;
                        $row['spent'] += $money;
                    }
                } else {
                    $known = min($amount, $row['units']);
                    $cost = $row['units'] > 0 ? $row['cost'] * $known / $row['units'] : 0.0;
                    if ($isTrade && $money !== null) {
                        $row['realized'] += $money * $known / $amount - $cost;
                        $sales[] = ['mint' => (string) $mint, 't' => $trade['t'], 'from' => $since[$mint] ?? $trade['t'], 'amount' => $amount, 'got' => $money, 'cost' => $cost, 'known' => $known / $amount];
                    }
                    if ($isTrade && ($money === null || $known < $amount * 0.999)) {
                        $row['partial'] = true;
                    }
                    $row['units'] -= $known;
                    $row['cost'] -= $cost;
                }
                unset($row);
            }
        }
    }
    return $book;
}

/** What each sold token fetched on the day. Sales with no known price are left out rather than counted as free. */
function pnl_sold(array $trades, array $prices): array
{
    $quote = fn($mint) => $mint === SOL_MINT || in_array($mint, PNL_DOLLARS, true);
    $sold = [];
    foreach ($trades as $trade) {
        $tokens = array_filter($trade['out'], fn($mint) => !$quote($mint), ARRAY_FILTER_USE_KEY);
        if ($trade['in'] === [] || count($trade['out']) !== 1 || $tokens === []) {
            continue;
        }
        $mint = (string) array_key_first($tokens);
        $got = 0.0;
        foreach ($trade['in'] as $in => $amount) {
            $price = price_near($prices, (string) $in, $trade['t']);
            $got = $price === null || $got === null ? null : $got + $amount * $price;
        }
        $got ??= ($price = price_near($prices, $mint, $trade['t'])) === null ? null : $tokens[$mint] * $price;
        if ($got !== null) {
            $sold[$mint] ??= ['units' => 0.0, 'got' => 0.0, 'sales' => 0];
            $sold[$mint] = ['units' => $sold[$mint]['units'] + $tokens[$mint], 'got' => $sold[$mint]['got'] + $got, 'sales' => $sold[$mint]['sales'] + 1];
        }
    }
    return $sold;
}

/** Which past prices the trades need: SOL when it changed hands, and both tokens when neither side was SOL or dollars. */
function pnl_needs(array $trades): array
{
    $need = [];
    foreach ($trades as $trade) {
        if ($trade['in'] === [] || $trade['out'] === []) {
            continue;
        }
        $mints = array_keys($trade['in'] + $trade['out']);
        $swapped = array_intersect([SOL_MINT, ...PNL_DOLLARS], $mints) === [];
        foreach ($mints as $mint) {
            if ($mint === SOL_MINT || ($swapped && token_meta((string) $mint) !== null)) {
                $need[$mint][] = intdiv($trade['t'], 3600) * 3600;
            }
        }
    }
    return $need;
}

/** A saved answer younger than $ttl, or null. */
function saved_body(string $file, int $ttl): ?array
{
    $saved = is_file($file) && time() - (int) filemtime($file) < $ttl ? json_decode((string) file_get_contents($file), true) : null;
    return is_array($saved) ? $saved : null;
}

function api_pnl(string $id, string $ip, ?callable $rpc = null, ?callable $history = null, ?callable $prices = null, ?callable $past = null, ?int $now = null): array
{
    if (sol_detect($id)['type'] !== 'address' || !sol_base58($id)) {
        return api_error(400, 'unknown');
    }
    $file = rpc_cache_dir() . '/pnl-' . sha1($id) . '.json';
    if ($now === null && ($saved = saved_body($file, 1800)) !== null) {
        return api_ok_body($saved);
    }
    if (!limits_take('pnl', $ip)['allowed']) {
        return api_error(429, 'rate-limited');
    }
    $txs = ($history ?? fn() => helius_history($id, PNL_PAGES))();
    if ($txs === null) {
        return api_error(502, 'offline');
    }
    $balances = [];
    $rpc = api_rpc($rpc);
    foreach (TOKEN_PROGRAMS as $program) {
        $found = $rpc('getTokenAccountsByOwner', [$id, ['programId' => $program], ['encoding' => 'jsonParsed']], TTL_ADDRESS);
        if (($found['error'] ?? null) !== null) {
            return api_rpc_error($found['error']);
        }
        foreach ($found['result']['value'] ?? [] as $entry) {
            $info = $entry['account']['data']['parsed']['info'] ?? [];
            $mint = (string) ($info['mint'] ?? '');
            $balances[$mint] = ($balances[$mint] ?? 0.0) + (float) ($info['tokenAmount']['amount'] ?? 0) / 10 ** (int) ($info['tokenAmount']['decimals'] ?? 0);
        }
    }

    $trades = wallet_trades($txs, $id);
    $then = prices_at_times(pnl_needs($trades), $past);
    $book = array_filter(pnl_book($trades, $then), fn($row) => $row['trades'] > 0);
    $unverified = count(array_filter(array_keys($book), fn($mint) => token_meta((string) $mint) === null));
    $book = array_filter($book, fn($mint) => token_meta((string) $mint) !== null, ARRAY_FILTER_USE_KEY);
    $priceMap = api_prices(array_map('strval', array_keys($book)), $prices);

    $rows = [];
    foreach ($book as $mint => $row) {
        // units that left without us seeing it cannot still be held
        $held = min($row['units'], $balances[$mint] ?? 0.0);
        $cost = $row['units'] > 0 ? $row['cost'] * $held / $row['units'] : 0.0;
        $value = api_usd($held, $priceMap[$mint] ?? null);
        $rows[] = [
            'token' => token_view((string) $mint),
            'held' => sol_decimal($held, 9),
            'spent' => round($row['spent'], 2),
            'cost' => round($cost, 2),
            'value' => $value,
            'open' => $value === null ? null : round($value - $cost, 2),
            'closed' => round($row['realized'], 2),
            'total' => round($row['realized'] + ($value === null ? 0.0 : $value - $cost), 2),
            'trades' => $row['trades'],
            'partial' => $row['partial'],
        ];
    }
    usort($rows, fn($a, $b) => abs($b['total']) <=> abs($a['total']));
    $sold = [];
    foreach (pnl_sold($trades, $then) as $mint => $row) {
        $today = isset($book[$mint]) ? api_usd($row['units'], $priceMap[$mint] ?? null) : null;
        if ($today !== null) {
            $sold[] = ['token' => token_view((string) $mint), 'amount' => sol_decimal($row['units'], 9), 'sales' => $row['sales'], 'got' => round($row['got'], 2), 'now' => $today, 'diff' => round($today - $row['got'], 2)];
        }
    }
    usort($sold, fn($a, $b) => abs($b['diff']) <=> abs($a['diff']));
    $body = [
        'tokens' => array_slice($rows, 0, 30),
        'sold' => array_slice($sold, 0, 20),
        'total' => round(array_sum(array_column($rows, 'total')), 2),
        'sampled' => count($txs),
        'since' => $trades[0]['t'] ?? null,
        // full pages all the way down mean there was more, or that the node stopped answering
        'more' => $txs !== [] && count($txs) % 100 === 0,
        'unverified' => $unverified,
    ];
    // a missing price is usually a passing outage, so that answer is not kept
    if ($now === null && array_filter($rows, fn($row) => $row['held'] !== '0' && $row['value'] === null) === []) {
        file_put_contents($file, json_encode($body));
    }
    return api_ok_body($body);
}

/** The wallet's calendar year: activity from its whole signature list, trades and fees from the newest transactions. */
function api_year(string $id, string $ip, ?callable $rpc = null, ?callable $history = null, ?callable $prices = null, ?int $now = null): array
{
    if (sol_detect($id)['type'] !== 'address' || !sol_base58($id)) {
        return api_error(400, 'unknown');
    }
    $clock = $now ?? time();
    // in January the year worth looking back on is the one that just ended
    $year = (int) gmdate('Y', $clock) - (gmdate('n', $clock) === '1' ? 1 : 0);
    $file = rpc_cache_dir() . '/year-' . $year . '-' . sha1($id) . '.json';
    if ($now === null && ($saved = saved_body($file, 21600)) !== null) {
        return api_ok_body($saved);
    }
    if (!limits_take('recap', $ip)['allowed']) {
        return api_error(429, 'rate-limited');
    }
    $rpc = api_rpc($rpc);
    $start = gmmktime(0, 0, 0, 1, 1, $year);
    $end = gmmktime(0, 0, 0, 1, 1, $year + 1);
    $deadline = microtime(true) + 20;
    $months = array_fill(0, 12, 0);
    $days = [];
    $total = $failed = 0;
    $first = null;
    $complete = false;
    $before = null;
    for ($page = 0; $page < YEAR_SIG_PAGES && microtime(true) < $deadline; $page++) {
        $found = $rpc('getSignaturesForAddress', [$id, ['limit' => 1000] + ($before === null ? [] : ['before' => $before])], 3600);
        if (($found['error'] ?? null) !== null) {
            if ($page === 0) {
                return api_rpc_error($found['error']);
            }
            break;
        }
        $entries = $found['result'] ?? [];
        foreach ($entries as $entry) {
            $t = (int) ($entry['blockTime'] ?? 0);
            if ($t < $start) {
                $complete = true;
                break 2;
            }
            if ($t >= $end) {
                continue;
            }
            $total++;
            $failed += ($entry['err'] ?? null) !== null ? 1 : 0;
            $months[(int) gmdate('n', $t) - 1]++;
            $days[gmdate('Y-m-d', $t)] = ($days[gmdate('Y-m-d', $t)] ?? 0) + 1;
            $first = ['signature' => (string) $entry['signature'], 'time' => $t];
        }
        if (count($entries) < 1000) {
            $complete = true;
            break;
        }
        $before = (string) end($entries)['signature'];
    }
    ksort($days);
    $streak = $run = 0;
    $previous = null;
    foreach (array_keys($days) as $day) {
        $run = $previous !== null && strtotime($day . ' UTC') - strtotime($previous . ' UTC') === 86400 ? $run + 1 : 1;
        $streak = max($streak, $run);
        $previous = $day;
    }
    arsort($days);

    $rows = ($history ?? fn() => helius_history($id, YEAR_PAGES, $start))();
    $txs = array_values(array_filter($rows ?? [], fn($tx) => (int) ($tx['timestamp'] ?? 0) >= $start && (int) ($tx['timestamp'] ?? 0) < $end));
    $fees = array_sum(array_map(fn($tx) => ($tx['feePayer'] ?? '') === $id ? (int) ($tx['fee'] ?? 0) : 0, $txs));
    $swaps = 0;
    $traded = [];
    $moves = [];
    foreach (wallet_trades($txs, $id) as $trade) {
        $isSwap = $trade['in'] !== [] && $trade['out'] !== [];
        $swaps += $isSwap ? 1 : 0;
        foreach ($trade['in'] + $trade['out'] as $mint => $amount) {
            if ($mint !== SOL_MINT && token_meta((string) $mint) === null) {
                continue;
            }
            $moves[] = ['mint' => (string) $mint, 'amount' => $amount, 'signature' => $trade['signature'], 'time' => $trade['t']];
            if ($isSwap && $mint !== SOL_MINT && !in_array($mint, PNL_DOLLARS, true)) {
                $traded[$mint] = ($traded[$mint] ?? 0) + 1;
            }
        }
    }
    $priceMap = api_prices(array_column($moves, 'mint'), $prices);
    $biggest = null;
    foreach ($moves as $move) {
        $usd = api_usd((float) $move['amount'], $priceMap[$move['mint']] ?? null);
        if ($usd !== null && $usd > ($biggest['usd'] ?? 0)) {
            $biggest = ['signature' => $move['signature'], 'usd' => $usd, 'amount' => sol_decimal($move['amount'], 4), 'symbol' => $move['mint'] === SOL_MINT ? 'SOL' : token_meta($move['mint'])['symbol'], 'time' => $move['time']];
        }
    }
    arsort($traded);
    $body = [
        'year' => $year, 'tx_count' => $total, 'complete' => $complete, 'failed' => $failed, 'active_days' => count($days), 'streak' => $streak,
        'busiest' => $days === [] ? null : ['date' => (string) array_key_first($days), 'count' => (int) reset($days)],
        'months' => $months, 'first' => $complete ? $first : null, 'sampled' => count($txs), 'swaps' => $swaps, 'fees_sol' => sol_sol((int) $fees),
        'tokens' => array_map(fn($mint, $count) => ['token' => token_view((string) $mint), 'count' => $count], array_slice(array_keys($traded), 0, 3), array_slice(array_values($traded), 0, 3)),
        'biggest' => $biggest,
    ];
    if ($now === null && $rows !== null && ($biggest !== null || $moves === [])) {
        file_put_contents($file, json_encode($body));
    }
    return api_ok_body($body);
}
