<?php
declare(strict_types=1);

/**
 * The facts behind a wallet's Victory Lap and Walk of Shame films, from its whole history.
 * A busy wallet takes a while to read, so each request does a few seconds of work and saves its place;
 * the page keeps asking until it is done. Only the picking of moments and the drawing happen in the browser.
 */

const LAP_TXS = 20000;
const LAP_PAGE = 200;
const LAP_PERPS = 6000;
const LAP_STEP_S = 6.0;
const LAP_TTL = 43200;
const LAP_DAYS = 448; // squares on screen
const LAP_PERPS_API = 'https://perps-api.jup.ag/v1/trades?walletAddress=';

/** Adds one page of transactions to the running totals. Only token moves are kept whole. */
function lap_read(array $state, array $txs, string $id): array
{
    foreach ($txs as $tx) {
        $t = (int) ($tx['blockTime'] ?? 0);
        $day = intdiv($t, 86400);
        $state['count']++;
        $state['days'][$day] = ($state['days'][$day] ?? 0) + 1;
        $key = $tx['transaction']['message']['accountKeys'][0] ?? '';
        if ((is_array($key) ? ($key['pubkey'] ?? '') : $key) === $id) {
            $state['fees'] += (int) ($tx['meta']['fee'] ?? 0);
        }
        if (($tx['meta']['err'] ?? null) !== null) {
            $state['failed']++;
            continue;
        }
        $row = past_row($tx, $id);
        $side = fn(string $s) => array_map(floatval(...), array_column(array_map(fn($m) => [$m['token']['mint'], $m['amount']], $row[$s]), 1, 0));
        $trade = ['t' => $t, 'in' => $side('in'), 'out' => $side('out')];
        if (array_diff(array_map('strval', array_keys($trade['in'] + $trade['out'])), [SOL_MINT, ...PNL_DOLLARS]) !== []) {
            $state['trades'][] = $trade;
        }
    }
    return $state;
}

/** The longest run of items in a row that pass, as [first, length]. */
function lap_run(array $list, callable $pass): array
{
    $best = [0, 0];
    $run = 0;
    foreach (array_values($list) as $i => $item) {
        $run = $pass($item) ? $run + 1 : 0;
        $best = $run > $best[1] ? [$i - $run + 1, $run] : $best;
    }
    return $best;
}

/** Leveraged trades: closes, runs, best and worst day, liquidations. Null when there were none. */
function lap_perps(array $rows): ?array
{
    if ($rows === []) {
        return null;
    }
    usort($rows, fn($a, $b) => $a['t'] <=> $b['t']);
    $closes = array_values(array_filter($rows, fn($r) => $r['pnl'] !== null));
    $pnls = fn(array $list) => array_map(fn($r) => round($r['pnl'], 2), array_values($list));
    [$from, $won] = lap_run($closes, fn($r) => $r['pnl'] > 0);
    [$at, $lost] = lap_run($closes, fn($r) => $r['pnl'] < 0);
    $losses = array_slice($closes, $at, $lost);
    $days = [];
    foreach ($closes as $r) {
        $days[intdiv($r['t'], 86400)][] = $r;
    }
    $sums = array_map(fn($list) => array_sum(array_column($list, 'pnl')), $days);
    $day = fn($d) => ['day' => (int) $d, 'usd' => round($sums[$d], 2), 'pnls' => $pnls($days[$d])];
    return [
        'closes' => count($closes), 'wins' => count(array_filter($closes, fn($r) => $r['pnl'] > 0)),
        'volume' => round(array_sum(array_column($rows, 'size')), 2), 'fees' => round(array_sum(array_column($rows, 'fee')), 2),
        'win_run' => $pnls(array_slice($closes, $from, $won)), 'loss_run' => $pnls($losses),
        'loss_day' => $lost > 0 && intdiv($losses[0]['t'], 86400) === intdiv(end($losses)['t'], 86400),
        'best_day' => $sums !== [] && max($sums) > 0 ? $day(array_search(max($sums), $sums, true)) : null,
        'worst_day' => $sums !== [] && min($sums) < 0 ? $day(array_search(min($sums), $sums, true)) : null,
        'liquidations' => array_values(array_map(fn($r) => [$r['coin'], $r['side'], round(abs((float) $r['pnl']), 2)], array_filter($rows, fn($r) => $r['liquidated']))),
    ];
}

function lap_perps_row(array $x): array
{
    return [
        't' => (int) ($x['createdTime'] ?? 0), 'size' => (float) ($x['size'] ?? 0), 'fee' => (float) ($x['fee'] ?? 0),
        'pnl' => ($x['action'] ?? '') === 'Decrease' && is_numeric($x['pnl'] ?? null) ? (float) $x['pnl'] : null,
        'coin' => explode('-', (string) ($x['positionName'] ?? '?'))[0], 'side' => (string) ($x['side'] ?? ''), 'liquidated' => ($x['orderType'] ?? '') === 'Liquidation',
    ];
}

/** Real prices between two moments as [0 to 1, price], or null when there are too few to draw. */
function lap_line(string $mint, int $from, int $to, callable $http): ?array
{
    $span = max(1, $to - $from);
    foreach ([[600, '1_SECOND', 1], [7200, '15_SECOND', 15], [28800, '1_MINUTE', 60], [432000, '15_MINUTE', 900], [5184000, '4_HOUR', 14400], [PHP_INT_MAX, '1_DAY', 86400]] as [$upTo, $interval, $step]) {
        if ($span <= $upTo) {
            break;
        }
    }
    $data = $http('https://datapi.jup.ag/v2/charts/' . rawurlencode($mint) . '?interval=' . $interval . '&to=' . $to * 1000 . '&candles=' . min(700, intdiv($span, $step) + 2));
    $points = [];
    foreach (is_array($data['candles'] ?? null) ? $data['candles'] : [] as $c) {
        if (is_numeric($c['time'] ?? null) && is_numeric($c['close'] ?? null) && $c['time'] >= $from - $step && $c['time'] <= $to) {
            $points[(int) $c['time']] = (float) $c['close'];
        }
    }
    ksort($points);
    if (count($points) < 6) {
        return null;
    }
    $keys = array_keys($points);
    $every = max(1, intdiv(count($keys), 160));
    $kept = array_values(array_filter($keys, fn($k, $i) => $i % $every === 0 || $i === count($keys) - 1, ARRAY_FILTER_USE_BOTH));
    $first = $kept[0];
    $width = max(1, end($kept) - $first);
    return array_map(fn($k) => [round(($k - $first) / $width, 4), $points[$k]], $kept);
}

/** The sale that made the most, the one that lost the most, and the one sold too early. */
function lap_sales(array $trades, array $then, callable $prices, callable $http, int $now): array
{
    $sales = [];
    pnl_book($trades, $then, $sales);
    $known = array_filter($sales, fn($s) => $s['known'] > 0.99 && $s['cost'] >= 1);
    $gain = fn($s) => $s['got'] - $s['cost'];
    usort($known, fn($a, $b) => $gain($b) <=> $gain($a));
    $flip = function (?array $s, int $way) use ($gain, $http): ?array {
        if ($s === null || $gain($s) * $way <= 0) {
            return null;
        }
        $line = lap_line($s['mint'], $s['from'], $s['t'], $http);
        // a line that goes the other way (part-sales, thin data) would tell a different story from the numbers
        $line = $line !== null && (end($line)[1] - $line[0][1]) * $way > 0 ? $line : null;
        return ['cost' => round($s['cost'], 2), 'got' => round($s['got'], 2), 'from' => $s['from'], 't' => $s['t'], 'line' => $line];
    };
    $sold = array_filter($sales, fn($s) => $s['known'] > 0.99 && token_meta($s['mint']) !== null);
    $price = $prices(array_values(array_unique(array_column($sold, 'mint'))));
    $early = null;
    foreach ($sold as $s) {
        $today = $price[$s['mint']] ?? null;
        $missed = $today === null ? 0 : $today * $s['amount'] - $s['got'];
        if ($missed >= 5 && $missed >= $s['got'] * 0.1 && $missed > ($early['missed'] ?? 0)) {
            $early = ['mint' => $s['mint'], 'symbol' => token_meta($s['mint'])['symbol'], 'sold' => $s['got'] / $s['amount'], 'now' => $today, 'missed' => round($missed, 2), 't' => $s['t']];
        }
    }
    if ($early !== null) {
        $early['line'] = lap_line($early['mint'], $early['t'], $now, $http);
    }
    return ['best' => $flip($known[0] ?? null, 1), 'worst' => $flip($known === [] ? null : end($known), -1), 'early' => $early];
}

/** Everything the two films can choose from. */
function lap_facts(array $state, array $then, callable $prices, callable $http, string $name, int $now): array
{
    ksort($state['days']);
    $keys = array_keys($state['days']);
    $last = $keys === [] ? 0 : end($keys);
    $gaps = array_map(fn($a, $b) => $b - $a - 1, array_slice($keys, 0, -1), array_slice($keys, 1));
    $all = $keys === [] ? [] : array_map(fn($d) => $state['days'][$d] ?? 0, range($keys[0], $last));
    $start = max($keys[0] ?? 0, $last - LAP_DAYS + 1);
    $busiest = $all === [] ? 0 : max($all);
    $swaps = array_filter($state['trades'], fn($t) => $t['in'] !== [] && $t['out'] !== []);
    $coins = array_diff(array_unique(array_map('strval', array_merge([], ...array_map(fn($t) => array_keys($t['in'] + $t['out']), array_values($swaps))))), [SOL_MINT, ...PNL_DOLLARS]);
    return [
        'done' => true, 'name' => $name, 'tx_count' => $state['count'], 'complete' => $state['next'] === null, 'failed' => $state['failed'], 'fees_sol' => sol_sol($state['fees']),
        'first_day' => $keys[0] ?? 0, 'last_day' => $last, 'active' => count($keys), 'streak' => lap_run($all, fn($n) => $n > 0)[1], 'gap' => $gaps === [] ? 0 : max($gaps),
        'busiest' => ['day' => $all === [] ? 0 : $keys[0] + (int) array_search($busiest, $all, true), 'count' => $busiest],
        'days_from' => $start, 'days' => $all === [] ? [] : array_slice($all, $start - $keys[0]),
        'swaps' => count($swaps), 'coins' => count($coins), 'perps' => lap_perps($state['perps']), 'perps_read' => $state['perps_read'],
        ...lap_sales(array_reverse($state['trades']), $then, $prices, $http, $now), 'made' => $now,
    ];
}

function api_lap(string $id, string $ip, ?callable $rpc = null, ?callable $http = null, ?callable $prices = null, ?callable $past = null, ?callable $names = null, ?int $now = null, float $step = LAP_STEP_S): array
{
    if (sol_detect($id)['type'] !== 'address' || !sol_base58($id)) {
        return api_error(400, 'unknown');
    }
    $file = rpc_cache_dir() . '/lap-' . sha1($id) . '.json';
    if (($saved = saved_body($file, LAP_TTL)) !== null) {
        return api_ok_body($saved);
    }
    $place = rpc_cache_dir() . '/lap-part-' . sha1($id) . '.json';
    @mkdir(dirname($place), 0775, true);
    $lock = fopen($place . '.lock', 'c');
    $state = saved_body($place, 900);
    $progress = fn(?array $s) => api_ok_body(['done' => false, 'read' => $s['count'] ?? 0, 'stage' => $s['stage'] ?? 'history']);
    // someone else is already reading this wallet, so just say how far it has got
    if ($lock === false || !flock($lock, LOCK_EX | LOCK_NB)) {
        return $progress($state);
    }
    if ($state === null) {
        if (!limits_take('lap', $ip)['allowed']) {
            return api_error(429, 'rate-limited');
        }
        if (!limits_take('lap-all', 'everyone')['allowed']) {
            return api_error(429, 'lap-busy');
        }
        $state = ['stage' => 'history', 'next' => '', 'count' => 0, 'failed' => 0, 'fees' => 0, 'days' => [], 'trades' => [], 'perps' => [], 'perps_at' => 0, 'perps_read' => true];
    }
    $http ??= fn(string $url) => api_jup_get($url, 600);
    $rpc = api_rpc($rpc);
    $deadline = microtime(true) + $step;
    do {
        if ($state['stage'] === 'history') {
            $out = $rpc('getTransactionsForAddress', [$id, ['transactionDetails' => 'full', 'encoding' => 'jsonParsed', 'maxSupportedTransactionVersion' => 1, 'sortOrder' => 'desc', 'limit' => LAP_PAGE, 'filters' => ['tokenAccounts' => 'balanceChanged']] + ($state['next'] === '' ? [] : ['paginationToken' => $state['next']])], 0);
            if (($out['error'] ?? null) !== null) {
                file_put_contents($place, json_encode($state));
                return api_rpc_error($out['error']);
            }
            $txs = $out['result']['data'] ?? [];
            $state = lap_read($state, $txs, $id);
            $state['next'] = $txs === [] ? null : ($out['result']['paginationToken'] ?? null);
            if ($state['next'] === null || $state['count'] >= LAP_TXS) {
                $state['stage'] = 'perps';
            }
        } elseif ($state['stage'] === 'perps') {
            $data = $http(LAP_PERPS_API . rawurlencode($id) . '&start=' . $state['perps_at'] . '&end=' . ($state['perps_at'] + 100));
            $rows = is_array($data['dataList'] ?? null) ? $data['dataList'] : null;
            $state['perps_read'] = $state['perps_read'] && $rows !== null;
            foreach ($rows ?? [] as $row) {
                // pages shift when a trade lands while we read, so the same one can show up twice
                $state['perps'][sha1(json_encode([$row['txHash'] ?? '', $row['action'] ?? '', $row['positionPubkey'] ?? '', $row['size'] ?? '', $row['pnl'] ?? '']))] = lap_perps_row($row);
            }
            $state['perps_at'] += 100;
            if ($rows === null || $rows === [] || $state['perps_at'] >= min(LAP_PERPS, (int) ($data['count'] ?? 0))) {
                $state['stage'] = 'prices';
            }
        } else {
            $then = prices_at_times(pnl_needs(array_reverse($state['trades'])), $past);
            $name = ($names ?? fn() => (string) (api_wallet_name($id, $ip)['body']['name'] ?? ''))();
            $body = lap_facts($state, $then, fn(array $mints) => api_prices($mints, $prices), $http, $name, $now ?? time());
            file_put_contents($file, json_encode($body));
            @unlink($place);
            return api_ok_body($body);
        }
    } while (microtime(true) < $deadline);
    file_put_contents($place, json_encode($state));
    return $progress($state);
}
