<?php
declare(strict_types=1);

/** A wallet's full history, a page at a time, with filters. The CSV download is made in the browser from the same pages. */

const PAST_SHOW = ['all', 'swap', 'in', 'out', 'failed'];
// a rare filter can match nothing in a page, so a few are read before handing back what was found
const PAST_READS = 3;
const PAST_ENOUGH = 20;

/** What one transaction did to $id: exact amounts in and out, and who was on the other side. */
function past_row(array $tx, string $id): array
{
    $meta = $tx['meta'] ?? [];
    $message = $tx['transaction']['message'] ?? [];
    $keys = array_map(fn($k) => is_array($k) ? (string) ($k['pubkey'] ?? '') : (string) $k, $message['accountKeys'] ?? []);
    $payer = ($keys[0] ?? '') === $id;
    $row = [
        'signature' => (string) ($tx['transaction']['signatures'][0] ?? ''), 'time' => isset($tx['blockTime']) ? (int) $tx['blockTime'] : null, 'kind' => 'failed',
        'in' => [], 'out' => [], 'fee' => $payer ? sol_sol((int) ($meta['fee'] ?? 0)) : '', 'deposits' => '', 'with' => '', 'app' => '', 'spam' => false,
    ];
    foreach ($message['instructions'] ?? [] as $instruction) {
        $program = (string) ($instruction['programId'] ?? '');
        if ($program !== '' && $program !== 'ComputeBudget111111111111111111111111111111') {
            $row['app'] = sol_program_name($program);
            break;
        }
    }
    if (($meta['err'] ?? null) !== null) {
        return $row;
    }
    $raw = [];
    $decimals = [SOL_MINT => 9];
    foreach (['preTokenBalances' => -1, 'postTokenBalances' => 1] as $field => $sign) {
        foreach ($meta[$field] ?? [] as $b) {
            if (($b['owner'] ?? '') === $id) {
                $mint = (string) ($b['mint'] ?? '');
                $decimals[$mint] = (int) ($b['uiTokenAmount']['decimals'] ?? 0);
                $raw[$mint] = ($raw[$mint] ?? 0) + $sign * (int) ($b['uiTokenAmount']['amount'] ?? 0);
            }
        }
    }
    $at = array_search($id, $keys, true);
    $lamports = $at === false ? 0 : (int) ($meta['postBalances'][$at] ?? 0) - (int) ($meta['preBalances'][$at] ?? 0) + ($payer ? (int) ($meta['fee'] ?? 0) : 0);
    $raw = array_filter($raw);
    // opening and closing token accounts moves a little SOL that nobody would call a payment
    if ($raw !== [] && abs($lamports) < SOL_DUST_LAMPORTS) {
        $row['deposits'] = $lamports === 0 ? '' : sol_sol($lamports);
    } else {
        $raw[SOL_MINT] = ($raw[SOL_MINT] ?? 0) + $lamports;
    }
    foreach (array_filter($raw) as $mint => $amount) {
        $row[$amount > 0 ? 'in' : 'out'][] = ['token' => token_view((string) $mint), 'amount' => sol_shift((string) abs($amount), $decimals[$mint])];
    }
    $row['kind'] = $row['in'] !== [] && $row['out'] !== [] ? 'swap' : ($row['in'] !== [] ? 'in' : ($row['out'] !== [] ? 'out' : 'app'));
    if ($row['kind'] === 'in' || $row['kind'] === 'out') {
        [, $sol, $deltas] = wallet_deltas(['result' => $tx], $id);
        $mint = $row[$row['kind']][0]['token']['mint'];
        $best = 0.0;
        foreach ($mint === SOL_MINT ? $sol : array_map(fn($m) => $m[$mint] ?? 0.0, $deltas) as $who => $delta) {
            $moved = $row['kind'] === 'out' ? $delta : -$delta;
            if ((string) $who !== $id && $moved > $best) {
                $best = $moved;
                $row['with'] = (string) $who;
            }
        }
        $row['spam'] = $row['kind'] === 'in' && !$payer && array_filter($row['in'], fn($m) => $m['token']['known'] || $m['token']['mint'] === SOL_MINT) === [];
    }
    return $row;
}

/** Payments worth under a cent are sent to put a look-alike address in the history, so they count as spam too. */
function past_dust(array $rows, ?callable $prices): array
{
    $small = array_filter($rows, fn($r) => $r['kind'] === 'in' && $r['fee'] === '' && !$r['spam']);
    $book = api_prices(array_values(array_unique(array_merge([], ...array_map(fn($r) => array_column(array_column($r['in'], 'token'), 'mint'), array_values($small))))), $prices);
    foreach (array_keys($small) as $i) {
        $worth = array_map(fn($m) => isset($book[$m['token']['mint']]) ? $book[$m['token']['mint']] * (float) $m['amount'] : 1.0, $rows[$i]['in']);
        $rows[$i]['spam'] = array_sum($worth) < 0.01;
    }
    return $rows;
}

function api_past(string $id, array $query, string $ip, ?callable $rpc = null, ?callable $prices = null, ?int $now = null): array
{
    $text = fn(string $key) => is_string($query[$key] ?? null) ? trim($query[$key]) : '';
    $show = $text('show') === '' ? 'all' : $text('show');
    $cursor = $text('cursor');
    if (sol_detect($id)['type'] !== 'address' || !sol_base58($id) || !in_array($show, PAST_SHOW, true) || ($cursor !== '' && !preg_match('/^[0-9]{1,15}:[0-9]{1,9}$/', $cursor))) {
        return api_error(400, 'unknown');
    }
    $filters = ['tokenAccounts' => 'balanceChanged'];
    foreach (['from' => 'gte', 'to' => 'lte'] as $key => $side) {
        if ($text($key) === '') {
            continue;
        }
        if (!preg_match('/^(\d{4})-(\d\d)-(\d\d)$/', $text($key), $m) || !checkdate((int) $m[2], (int) $m[3], (int) $m[1])) {
            return api_error(400, 'bad-date');
        }
        $filters['blockTime'][$side] = (int) strtotime($text($key) . ' UTC') + ($key === 'to' ? 86399 : 0);
    }
    if ($show !== 'all') {
        $filters['status'] = $show === 'failed' ? 'failed' : 'succeeded';
    }
    $mint = '';
    $transfer = in_array($show, ['in', 'out'], true) ? ['direction' => $show] : [];
    if ($text('token') !== '') {
        $mints = ask_mints($text('token'));
        if (count($mints) !== 1) {
            return api_error(400, $mints === [] ? 'token-unknown' : 'token-many');
        }
        $mint = $mints[0];
        // native SOL has its own id in transfers
        $transfer['mint'] = $mint === SOL_MINT ? TRANSFER_SOL : $mint;
    }
    if ($text('with') !== '') {
        if (sol_detect($text('with'))['type'] !== 'address' || !sol_base58($text('with'))) {
            return api_error(400, 'bad-with');
        }
        $transfer['with'] = $text('with');
    }
    if ($transfer !== []) {
        $filters['tokenTransfer'] = $transfer;
    }
    $spam = $text('spam') === '1';
    $order = $text('order') === 'asc' ? 'asc' : 'desc';
    $file = rpc_cache_dir() . '/past-' . sha1(json_encode([$id, $filters, $show, $spam, $order, $cursor])) . '.json';
    if ($now === null && ($saved = saved_body($file, $cursor === '' ? 30 : 3600)) !== null) {
        return api_ok_body($saved);
    }
    if (!limits_take('past', $ip)['allowed']) {
        return api_error(429, 'rate-limited');
    }
    $rpc = api_rpc($rpc);
    $rows = [];
    $read = $hidden = 0;
    $reached = null;
    $next = $cursor === '' ? null : $cursor;
    for ($page = 0; $page < PAST_READS && count($rows) < PAST_ENOUGH; $page++) {
        // ttl 0: a page is over a megabyte, and the answer is saved instead
        $out = $rpc('getTransactionsForAddress', [$id, ['transactionDetails' => 'full', 'encoding' => 'jsonParsed', 'maxSupportedTransactionVersion' => 1, 'sortOrder' => $order, 'limit' => 100, 'filters' => $filters] + ($next === null ? [] : ['paginationToken' => $next])], 0);
        if (($out['error'] ?? null) !== null) {
            if ($page === 0) {
                return api_rpc_error($out['error']);
            }
            break;
        }
        $data = $out['result']['data'] ?? [];
        $read += count($data);
        foreach (past_dust(array_map(fn($tx) => past_row($tx, $id), $data), $prices) as $row) {
            $reached = $row['time'] ?? $reached;
            // a token payment also moves a little SOL, which is not what a SOL filter is after
            $moved = array_column(array_column([...$row['in'], ...$row['out']], 'token'), 'mint');
            if (($show !== 'all' && $row['kind'] !== $show) || ($mint !== '' && $row['kind'] !== 'failed' && !in_array($mint, $moved, true))) {
                continue;
            }
            if ($row['spam'] && !$spam) {
                $hidden++;
                continue;
            }
            $rows[] = $row;
        }
        $next = $out['result']['paginationToken'] ?? null;
        if ($next === null || $data === []) {
            $next = null;
            break;
        }
    }
    $names = [];
    foreach (array_unique(array_column($rows, 'with')) as $address) {
        if ($address !== '' && ($name = known_name($address)) !== '') {
            $names[$address] = $name;
        }
    }
    $body = ['rows' => $rows, 'names' => (object) $names, 'cursor' => $next, 'read' => $read, 'hidden' => $hidden, 'reached' => $reached];
    if ($now === null) {
        file_put_contents($file, json_encode($body));
    }
    return api_ok_body($body);
}
