<?php
declare(strict_types=1);

/** One-paste scam check, the whale feed and a token's life story. */

const WHALE_FLOORS = [100000, 1000000, 10000000];

/**
 * Every warning sign we can find for a token, wallet or transaction. No signs is reported as "none found", never as safe.
 */
function api_scam(string $id, string $ip, ?callable $rpc = null, ?callable $http = null, ?callable $sw = null, ?int $now = null): array
{
    if ($limited = api_gate($ip)) {
        return $limited;
    }
    $type = sol_detect($id)['type'];
    if (!in_array($type, ['address', 'tx'], true) || !sol_base58($id)) {
        return api_error(400, 'unknown');
    }
    $clock = $now ?? time();
    $rpc = api_rpc($rpc);
    $http ??= fn(string $url) => api_jup_get($url, TTL_CHART);
    if ($type === 'tx') {
        $raw = $rpc('getTransaction', [$id, ['maxSupportedTransactionVersion' => 1, 'encoding' => 'jsonParsed']], TTL_TX);
        if (($raw['error'] ?? null) !== null) {
            return $raw['error'] === 'not-found' ? api_error(404, 'not-found') : api_rpc_error($raw['error']);
        }
        $found = scam_transaction($raw);
    } else {
        $account = $rpc('getAccountInfo', [$id, ['encoding' => 'jsonParsed']], TTL_ADDRESS);
        if (($account['error'] ?? null) !== null) {
            return api_rpc_error($account['error']);
        }
        $value = $account['result']['value'] ?? null;
        $found = ($value['data']['parsed']['type'] ?? '') === 'mint' ? scam_token($id, $value['data']['parsed']['info'] ?? [], $http, $rpc, $clock) : scam_wallet($id, $value, $rpc, $sw, $clock);
    }
    $order = ['bad' => 0, 'warn' => 1, 'info' => 2];
    usort($found['flags'], fn($a, $b) => $order[$a['level']] <=> $order[$b['level']]);
    $bad = count(array_filter($found['flags'], fn($f) => $f['level'] === 'bad'));
    $warn = count(array_filter($found['flags'], fn($f) => $f['level'] === 'warn'));
    return api_ok_body(['id' => $id, 'verdict' => $bad > 0 ? 'danger' : ($warn > 0 ? 'careful' : 'none'), 'bad' => $bad, 'warn' => $warn] + $found);
}

function scam_flag(string $level, string $title, string $detail, string $address = ''): array
{
    return ['level' => $level, 'title' => $title, 'detail' => $detail, 'address' => $address];
}

function scam_token(string $mint, array $info, callable $http, callable $rpc, int $now): array
{
    $flags = [];
    $checked = ['Who can create, freeze or take the tokens'];
    $missed = [];
    $verified = token_meta($mint) !== null;
    $item = $http('https://lite-api.jup.ag/tokens/v2/search?query=' . rawurlencode($mint));
    $item = is_array($item) ? $item[0] ?? [] : null;
    $why = [
        'More can be minted' => 'Whoever controls it can create as many more as they like, which can make yours worth less.',
        'Your tokens can be frozen' => 'Whoever controls it can lock the tokens in your wallet, so you could not sell. Real dollar coins have this too.',
        'An authority can move or burn anyone’s tokens' => 'Someone can take these tokens straight out of your wallet, without asking.',
        'Every transfer runs extra program code' => 'That code decides whether a transfer or a sale goes through.',
        'Cannot be transferred' => 'You could not sell it or send it on.',
        'New accounts start frozen' => 'You could receive it and not be able to move it.',
        'Not on the verified list' => 'Anyone can make a token with any name and picture. This one has not been checked by anyone we rely on.',
    ];
    foreach (token_safety($info, $verified, $item)['checks'] as $check) {
        if (in_array($check['level'], ['warn', 'bad'], true)) {
            // known tokens keep some of these powers for good reasons, so there it is a fact and not an alarm
            $flags[] = scam_flag($verified && $check['level'] === 'warn' ? 'info' : $check['level'], $check['label'], $why[$check['label']] ?? 'It is taken every time the token moves.');
        }
    }
    $report = $http('https://api.rugcheck.xyz/v1/tokens/' . rawurlencode($mint) . '/report');
    $symbol = (string) ($item['symbol'] ?? $report['tokenMeta']['symbol'] ?? '');
    if (!$verified && $symbol !== '') {
        $checked[] = 'Whether it copies a verified token’s name';
        foreach (meta_fetch_index() as $real => $meta) {
            if ($real !== $mint && strcasecmp((string) ($meta['symbol'] ?? ''), $symbol) === 0) {
                $flags[] = scam_flag('bad', 'Copies the name of a verified token', 'It calls itself ' . mb_substr($symbol, 0, 20) . ', but the verified ' . $meta['symbol'] . ' is a different token, at the address below.', (string) $real);
                break;
            }
        }
    }
    if ($item === null) {
        $missed[] = 'trading and age';
    } else {
        $checked[] = 'How old it is and how much money is behind it';
        $born = strtotime((string) ($item['firstPool']['createdAt'] ?? '')) ?: null;
        $pool = $item['liquidity'] ?? null;
        if ($born !== null && $now - $born < 7 * 86400) {
            $days = intdiv($now - $born, 86400);
            $flags[] = scam_flag('warn', 'Very new', 'It started trading ' . ($days < 1 ? 'less than a day' : $days . ' day' . ($days === 1 ? '' : 's')) . ' ago. Most scam tokens are gone within a week.');
        }
        if (is_numeric($pool) && $pool < 10000) {
            $flags[] = scam_flag('warn', 'Hardly any money to sell into', 'About $' . number_format((float) $pool) . ' sits in its trading pools, so even a small sale could crash the price or fail.');
        } elseif ($pool === null && !$verified) {
            $flags[] = scam_flag('warn', 'No trading pool found', 'We could not find anywhere to sell it.');
        }
    }
    if ($report === null) {
        $missed[] = 'RugCheck’s report';
    } else {
        $checked[] = 'RugCheck’s public report';
        if ($report['rugged'] ?? false) {
            $flags[] = scam_flag('bad', 'RugCheck marks it as rugged', 'The people behind it appear to have pulled the money out already.');
        }
        foreach (array_slice($report['risks'] ?? [], 0, 6) as $risk) {
            $danger = ($risk['level'] ?? '') === 'danger';
            if ($danger || !$verified) {
                $flags[] = scam_flag($danger ? 'bad' : 'warn', mb_substr((string) ($risk['name'] ?? 'Risk'), 0, 60), 'RugCheck says: ' . mb_substr((string) ($risk['description'] ?? ''), 0, 160));
            }
        }
    }
    $holders = token_holders($mint, $http, $rpc);
    if ($holders === null || $holders['holders'] === []) {
        $missed[] = 'the biggest holders';
    } else {
        $checked[] = 'How much the biggest wallets hold';
        $people = array_values(array_filter($holders['holders'], fn($h) => !$h['pool'] && $h['label'] === ''));
        $top = array_sum(array_column(array_slice($people, 0, 10), 'pct'));
        if (($people[0]['pct'] ?? 0) >= 20) {
            $flags[] = scam_flag($verified ? 'info' : 'warn', 'One wallet holds ' . $people[0]['pct'] . '%', 'If it sells, the price falls hard. It may be a person, or a contract we cannot name.', $people[0]['owner']);
        } elseif ($top >= 50) {
            $flags[] = scam_flag($verified ? 'info' : 'warn', 'Ten wallets hold ' . round($top) . '%', 'A handful of holders can move the price as they like.');
        }
    }
    foreach ($flags as $i => $flag) {
        foreach (array_slice($flags, 0, $i) as $earlier) {
            if (strcasecmp($earlier['title'], $flag['title']) === 0) {
                unset($flags[$i]);
            }
        }
    }
    return ['kind' => 'token', 'token' => token_view($mint), 'name' => $symbol, 'flags' => array_values($flags), 'checked' => $checked, 'missed' => $missed];
}

function scam_wallet(string $id, ?array $account, callable $rpc, ?callable $sw, int $now): array
{
    $flags = [];
    $checked = ['The US sanctions list and published hack reports'];
    $missed = [];
    $name = api_labels([$id], $sw)[$id] ?? '';
    if (($risk = known_risk($id)) !== null) {
        $flags[] = scam_flag('bad', $risk['title'], $risk['detail']);
    }
    if ($account['executable'] ?? false) {
        $flags[] = scam_flag('warn', 'This is an app’s code, not a wallet', 'SOL or tokens sent straight to it would very likely be lost.');
    } elseif (in_array($account['owner'] ?? '', TOKEN_PROGRAMS, true)) {
        $flags[] = scam_flag('info', 'This is one token account inside a wallet', 'Check the wallet that owns it instead.', (string) ($account['data']['parsed']['info']['owner'] ?? ''));
    }
    $first = $rpc('getTransactionsForAddress', [$id, ['transactionDetails' => 'signatures', 'sortOrder' => 'asc', 'limit' => 1]], 3600);
    if (($first['error'] ?? null) !== null) {
        $missed[] = 'its age';
    } else {
        $checked[] = 'How old it is';
        $born = $first['result']['data'][0]['blockTime'] ?? null;
        if ($born === null) {
            $flags[] = scam_flag('warn', 'Never been used', 'There is no history to judge it by. Check every character of the address before sending anything.');
        } elseif ($now - $born < 7 * 86400) {
            $flags[] = scam_flag('warn', 'Brand new wallet', 'Its first transaction was ' . max(1, intdiv($now - $born, 3600)) . ' hours ago. Scammers use a fresh wallet for each round.');
        }
    }
    $moves = wallet_transfers($id, ['sortOrder' => 'desc'], 2, $rpc, TTL_CHART);
    if ($moves === null) {
        $missed[] = 'its recent payments';
    } else {
        $checked[] = 'Its newest ' . count($moves['rows']) . ' payments';
        $dusted = [];
        $peers = [];
        foreach ($moves['rows'] as $row) {
            $peer = $row['from'] === $id ? $row['to'] : $row['from'];
            $peers[$peer] = true;
            if ($row['from'] === $id && $row['mint'] === SOL_MINT && $row['amount'] < DUST_LAMPORTS / 1e9) {
                $dusted[$peer] = true;
            }
        }
        if (count($dusted) >= 20) {
            $flags[] = scam_flag('bad', 'Sends specks of SOL to strangers', 'It recently sent almost nothing to ' . count($dusted) . ' different wallets. That is how scammers plant look-alike addresses in people’s histories.');
        }
        foreach (array_keys($peers) as $peer) {
            if (known_risk((string) $peer) !== null) {
                $flags[] = scam_flag('bad', 'Has dealt with a flagged wallet', 'It exchanged money with a wallet named on a sanctions list or in a hack report.', (string) $peer);
                break;
            }
        }
    }
    return ['kind' => 'wallet', 'token' => null, 'name' => $name, 'flags' => $flags, 'checked' => $checked, 'missed' => $missed];
}

function scam_transaction(array $raw): array
{
    $flags = array_map(fn($w) => scam_flag(isset($w['addresses']) && str_contains($w['title'], 'list') || str_contains($w['title'], 'hack') ? 'bad' : 'warn', $w['title'], $w['detail'], $w['addresses'][0] ?? ''), scam_flags([$raw]));
    $keys = array_map(fn($k) => is_array($k) ? $k : ['pubkey' => $k], $raw['result']['transaction']['message']['accountKeys'] ?? []);
    $signers = array_values(array_map(fn($k) => (string) $k['pubkey'], array_filter($keys, fn($k) => $k['signer'] ?? false)));
    $mine = $signers;
    foreach ($raw['result']['meta']['preTokenBalances'] ?? [] as $b) {
        if (in_array($b['owner'] ?? '', $signers, true)) {
            $mine[] = (string) ($keys[$b['accountIndex']]['pubkey'] ?? '');
        }
    }
    $all = [...($raw['result']['transaction']['message']['instructions'] ?? []), ...array_merge([], ...array_column($raw['result']['meta']['innerInstructions'] ?? [], 'instructions'))];
    foreach (precheck_flags(array_values(array_filter(array_map('precheck_action', $all))), $signers, $mine, fn(string $a) => known_name($a) ?: sol_short($a)) as $flag) {
        $flags[] = scam_flag($flag['level'], $flag['title'], str_replace(['your ', 'you own', 'Your '], ['the signer’s ', 'they own', 'The signer’s '], $flag['detail']), $flag['address']);
    }
    foreach (tx_flows($raw) as $flow) {
        if ($flow['mint'] !== SOL_MINT && token_meta($flow['mint']) === null) {
            $flags[] = scam_flag('warn', 'Unverified token', 'Anyone can make a token with any name. Check this one before trusting it.', $flow['mint']);
            break;
        }
    }
    return ['kind' => 'transaction', 'token' => null, 'name' => '', 'flags' => $flags, 'checked' => ['Permissions and control handed over', 'Look-alike addresses, dust and links in memos', 'The US sanctions list and published hack reports'], 'missed' => []];
}

/** Large transfers as they are found, newest first, from Farbeam's public feed of exchange wallets and sampled blocks. */
function api_whales(int $floor, ?callable $get = null, ?callable $sw = null): array
{
    if (!in_array($floor, WHALE_FLOORS, true)) {
        return api_error(400, 'unknown');
    }
    $get ??= fn(string $url) => api_jup_get($url, 30);
    $data = $get('https://farbeamlabs.com/api/v1/transfers?chain=solana&limit=100&min_usd=' . $floor)['data'] ?? null;
    if (!is_array($data)) {
        return api_error(502, 'offline');
    }
    $moves = [];
    foreach ($data as $row) {
        $usd = (float) ($row['usd'] ?? 0);
        $key = ($row['tx'] ?? '') . ($row['token_address'] ?? '');
        if (sol_detect((string) ($row['tx'] ?? ''))['type'] !== 'tx' || !swap_address($row['from'] ?? null) || !swap_address($row['to'] ?? null) || $usd <= ($moves[$key]['usd'] ?? 0)) {
            continue;
        }
        $moves[$key] = ['usd' => $usd, 'row' => $row];
    }
    $addresses = array_merge([], ...array_map(fn($m) => [$m['row']['from'], $m['row']['to']], array_values($moves)));
    $names = api_labels($addresses, $sw);
    $exchanges = known_wallets()['exchanges'];
    $side = fn(array $row, string $end) => [
        'address' => $row[$end],
        'name' => $names[$row[$end]] ?? mb_substr((string) ($row[$end . '_label'] ?? ''), 0, 40),
        'exchange' => isset($exchanges[$row[$end]]) || ($row[$end . '_type'] ?? '') === 'exchange',
    ];
    return api_ok_body(['moves' => array_map(fn($m) => [
        'signature' => $m['row']['tx'],
        'time' => (int) strtotime((string) ($m['row']['ts'] ?? '')),
        'amount' => (float) ($m['row']['amount'] ?? 0),
        'usd' => round($m['usd'], 2),
        'symbol' => mb_substr((string) (($m['row']['token'] ?? '') ?: 'tokens'), 0, 16),
        'mint' => (string) ($m['row']['token_address'] ?? SOL_MINT),
        'token' => token_view((string) ($m['row']['token_address'] ?? SOL_MINT)),
        'from' => $side($m['row'], 'from'),
        'to' => $side($m['row'], 'to'),
    ], array_slice(array_values($moves), 0, 60))]);
}

/** The deepest fall from a high that came before it: [index of the high, index of the low, share lost]. */
function biggest_fall(array $closes): array
{
    $best = [0, 0, 0.0];
    $high = 0;
    foreach ($closes as $i => $close) {
        if ($close > $closes[$high]) {
            $high = $i;
        }
        $lost = $closes[$high] > 0 ? 1 - $close / $closes[$high] : 0.0;
        if ($lost > $best[2]) {
            $best = [$high, $i, $lost];
        }
    }
    return $best;
}

/** A token's life in chapters: who made it, who bought first, its peak, its worst fall and where it is now. */
function api_life(string $mint, string $ip, ?callable $rpc = null, ?callable $http = null, ?int $now = null): array
{
    if (sol_detect($mint)['type'] !== 'address' || !sol_base58($mint)) {
        return api_error(400, 'unknown');
    }
    $file = rpc_cache_dir() . '/life-' . sha1($mint) . '.json';
    if ($now === null && ($saved = saved_body($file, 21600)) !== null) {
        return api_ok_body($saved);
    }
    if (!limits_take('life', $ip)['allowed']) {
        return api_error(429, 'rate-limited');
    }
    $clock = $now ?? time();
    $rpc = api_rpc($rpc);
    $http ??= fn(string $url) => api_jup_get($url, TTL_POOL);
    $chapters = [];
    $buyers = [];
    $creator = '';
    $born = null;
    // wrapped SOL was never launched, so it only has a price story
    $early = $mint === SOL_MINT ? [] : ($rpc('getTransactionsForAddress', [$mint, ['transactionDetails' => 'full', 'encoding' => 'jsonParsed', 'maxSupportedTransactionVersion' => 1, 'sortOrder' => 'asc', 'limit' => 100, 'filters' => ['status' => 'succeeded']]], 0)['result']['data'] ?? []);
    foreach ($early as $i => $tx) {
        $signers = array_map(fn($k) => (string) $k['pubkey'], array_filter($tx['transaction']['message']['accountKeys'] ?? [], fn($k) => is_array($k) && ($k['signer'] ?? false)));
        if ($i === 0) {
            $creator = (string) (reset($signers) ?: '');
            $born = (int) ($tx['blockTime'] ?? 0);
            continue;
        }
        [, $sol, $deltas] = wallet_deltas(['result' => $tx], '');
        foreach ($signers as $who) {
            $got = $deltas[$who][$mint] ?? 0.0;
            $paid = ($sol[$who] ?? 0) < -SOL_DUST_LAMPORTS || array_filter($deltas[$who] ?? [], fn($d) => $d < 0) !== [];
            if ($who !== $creator && $got > 0 && $paid && !isset($buyers[$who]) && count($buyers) < 8) {
                $buyers[$who] = ['owner' => $who, 'time' => (int) ($tx['blockTime'] ?? 0), 'amount' => sol_decimal($got, 6), 'signature' => (string) ($tx['transaction']['signatures'][0] ?? ''), 'holds' => null];
            }
        }
    }
    foreach ($buyers as $who => &$buyer) {
        $left = $rpc('getTokenAccountsByOwner', [(string) $who, ['mint' => $mint], ['encoding' => 'jsonParsed']], TTL_POOL);
        if (($left['error'] ?? null) === null) {
            $buyer['holds'] = array_sum(array_map(fn($e) => (float) ($e['account']['data']['parsed']['info']['tokenAmount']['amount'] ?? 0), $left['result']['value'] ?? [])) > 0;
        }
    }
    unset($buyer);

    $age = $born === null ? PHP_INT_MAX : $clock - $born;
    [$bar, $count] = $age < 3 * 86400 ? ['15_MINUTE', 300] : ($age < 30 * 86400 ? ['1_HOUR', 720] : ['1_DAY', 2000]);
    $chart = $http('https://datapi.jup.ag/v2/charts/' . rawurlencode($mint) . '?interval=' . $bar . '&to=' . (intdiv($clock, 3600) * 3600000) . '&candles=' . $count);
    $points = array_map(fn($c) => ['t' => (int) $c['time'], 'c' => (float) $c['close']], array_values(array_filter($chart['candles'] ?? [], fn($c) => isset($c['time'], $c['close']) && $c['close'] > 0)));
    usort($points, fn($a, $b) => $a['t'] <=> $b['t']);
    if (count($points) < 3 && $born === null) {
        return $chart === null ? api_error(502, 'offline') : api_error(404, 'not-found');
    }
    $add = function (string $kind, int $t, string $title, string $text) use (&$chapters): void {
        $chapters[] = ['kind' => $kind, 't' => $t, 'title' => $title, 'text' => $text];
    };
    if ($born !== null) {
        $add('born', $born, 'Created', 'It was made by the wallet ' . (known_name($creator) ?: sol_short($creator)) . '.');
    }
    if ($buyers !== []) {
        $known = array_filter(array_column($buyers, 'holds'), 'is_bool');
        $kept = count(array_filter($known));
        $one = reset($buyers);
        $gap = $born === null ? 0 : $one['time'] - $born;
        $after = $gap < 60 ? 'within a minute' : ($gap < 7200 ? round($gap / 60) . ' minutes later' : ($gap < 172800 ? round($gap / 3600) . ' hours later' : round($gap / 86400) . ' days later'));
        $add('buyers', $one['time'], 'First buyers', 'The first buyer we can see came ' . $after . '. ' . ($known === [] ? '' : 'Of the first ' . count($known) . ', ' . ($kept === 0 ? 'none still hold any' : $kept . ' still hold' . ($kept === 1 ? 's' : '') . ' some') . '.'));
    }
    if (count($points) >= 3) {
        $closes = array_column($points, 'c');
        $last = count($points) - 1;
        $peak = (int) array_search(max($closes), $closes, true);
        $add('start', $points[0]['t'], 'Price history begins', 'The oldest price we have is ' . api_price_text($closes[0]) . '.');
        if ($peak > 0 && $closes[$peak] > $closes[0] * 1.05) {
            $rise = $closes[$peak] / $closes[0];
            $add('peak', $points[$peak]['t'], 'The peak', 'It reached ' . api_price_text($closes[$peak]) . ', ' . ($rise >= 2 ? str_replace('.0', '', number_format($rise, $rise < 10 ? 1 : 0)) . ' times that first price' : 'up ' . round(($rise - 1) * 100) . '%') . '.');
        }
        [, $low, $lost] = biggest_fall($closes);
        if ($lost >= 0.2) {
            $add('crash', $points[$low]['t'], 'The worst fall', 'By this day it had lost ' . floor($lost * 1000) / 10 . '% from its high, down to ' . api_price_text($closes[$low]) . '.');
        }
        $off = 1 - $closes[$last] / $closes[$peak];
        $add('now', $points[$last]['t'], 'Today', 'It trades at ' . api_price_text($closes[$last]) . ', ' . ($off < 0.01 ? 'at its highest.' : floor($off * 1000) / 10 . '% below the peak.'));
    }
    // equal times keep the order they were written in, so a launch always comes before its first buyer
    usort($chapters, fn($a, $b) => $a['t'] <=> $b['t']);
    // the chart is a few hundred pixels wide, so two hundred points draw the same line; the peaks are kept
    $step = max(1, (int) ceil(count($points) / 240));
    $marks = array_column($chapters, 't');
    $points = array_values(array_filter($points, fn($p, $i) => $i % $step === 0 || $i === count($points) - 1 || in_array($p['t'], $marks, true), ARRAY_FILTER_USE_BOTH));
    $body = ['creator' => $creator, 'born' => $born, 'chapters' => $chapters, 'buyers' => array_values($buyers), 'points' => $points];
    if ($now === null && $chart !== null) {
        file_put_contents($file, json_encode($body));
    }
    return api_ok_body($body);
}
