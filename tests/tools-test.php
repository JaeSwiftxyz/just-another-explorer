<?php
declare(strict_types=1);

const T_BONK = 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263';
const T_JUP6 = 'JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4';
const T_SPL = 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA';

function t_tokens(): void
{
    file_put_contents(meta_index_file(), json_encode([
        API_USDC => ['symbol' => 'USDC', 'name' => 'USD Coin', 'icon' => ''],
        T_BONK => ['symbol' => 'BONK', 'name' => 'Bonk', 'icon' => ''],
    ]));
    meta_reset_cache();
}

/** One parsed history row: what the wallet gained or lost, in whole units. */
function t_row(int $t, array $change, array $more = []): array
{
    $tokens = array_diff_key($change, [SOL_MINT => 1]);
    return $more + ['signature' => 's' . $t, 'timestamp' => $t, 'fee' => 5000, 'feePayer' => I_ME, 'transactionError' => null, 'instructions' => [], 'accountData' => [
        ['account' => I_ME, 'nativeBalanceChange' => (int) round(($change[SOL_MINT] ?? 0) * 1e9) - 5000, 'tokenBalanceChanges' => []],
        ['account' => 'ata', 'nativeBalanceChange' => 0, 'tokenBalanceChanges' => array_map(fn($mint, $a) => ['userAccount' => I_ME, 'mint' => $mint, 'rawTokenAmount' => ['tokenAmount' => (string) (int) round($a * 1e6), 'decimals' => 6]], array_keys($tokens), $tokens)],
    ]];
}

/** @param list<array{0:int,1:list<int>,2:string}> $ixs */
function t_tx(array $keys, array $ixs, ?int $version = null, int $signers = 1): string
{
    $bytes = implode('', array_map(fn($k) => str_pad(precheck_b58($k), 32, "\0", STR_PAD_LEFT), $keys));
    if ($version === 1) {
        $heads = implode('', array_map(fn($ix) => pack('CCv', $ix[0], count($ix[1]), strlen($ix[2])), $ixs));
        $bodies = implode('', array_map(fn($ix) => pack('C*', ...$ix[1]) . $ix[2], $ixs));
        return chr(0x81) . chr($signers) . "\0\1" . pack('V', 0b111) . str_repeat("\7", 32) . chr(count($ixs)) . chr(count($keys)) . $bytes . str_repeat("\0", 12) . $heads . $bodies . str_repeat("\0", 64 * $signers);
    }
    $body = implode('', array_map(fn($ix) => chr($ix[0]) . chr(count($ix[1])) . pack('C*', ...$ix[1]) . chr(strlen($ix[2])) . $ix[2], $ixs));
    return chr($signers) . str_repeat("\0", 64 * $signers) . ($version === 0 ? "\x80" : '') . chr($signers) . "\0\1" . chr(count($keys)) . $bytes . str_repeat("\7", 32) . chr(count($ixs)) . $body . ($version === 0 ? "\0" : '');
}

function t_check(string $tx, array $value, array $prices = [SOL_MINT => ['usdPrice' => 100.0], API_USDC => ['usdPrice' => 1.0]]): array
{
    $value += ['err' => null, 'fee' => 5000, 'logs' => [], 'innerInstructions' => [], 'loadedAddresses' => ['writable' => [], 'readonly' => []], 'preTokenBalances' => [], 'postTokenBalances' => []];
    return api_precheck(base64_encode($tx), api_test_ip(), api_rpc_fake(['simulateTransaction' => api_ok(['value' => $value])]), fn() => $prices, fn() => []);
}

test('the three transaction formats are read whole, and anything else is refused', function (): void {
    $ix = [[1, [0, 0], "\2\0\0\0" . pack('P', 5)]];
    foreach ([null, 0, 1] as $version) {
        $raw = t_tx([I_ME, I_SYS], $ix, $version);
        $tx = precheck_parse($raw);
        assert_same([[I_ME, I_SYS], 1, 1], [$tx['keys'], $tx['signers'], $tx['instructions'][0]['program']], 'version ' . $version);
        assert_same(null, precheck_parse($raw . 'x'), 'trailing bytes');
        assert_same(null, precheck_parse(substr($raw, 0, -1)), 'cut short');
        assert_same($raw, precheck_bytes(base64_encode($raw)));
        assert_same($raw, precheck_bytes(' "' . perps_b58($raw) . "\"\n"), 'base58');
    }
    assert_same(t_tx([I_ME, I_SYS], $ix, 0), precheck_bytes(base64_encode(substr(t_tx([I_ME, I_SYS], $ix, 0), 65))), 'a bare message gets empty signature slots');
    assert_same(null, precheck_parse(t_tx([I_ME, I_SYS], [[9, [], '']])), 'an instruction pointing at a missing account');
    assert_same(0, count(precheck_parse(t_tx([I_ME], [], 1))['instructions']), 'v1 allows no instructions');
    foreach (['', 'hello', I_ME, SIG, str_repeat('A', 9000)] as $junk) {
        assert_same(400, api_precheck($junk, api_test_ip(), fn() => api_fail('offline'))['status']);
    }
});

test('a drain hidden behind unchanged balances is still called out', function (): void {
    t_tokens();
    $same = ['preBalances' => [1000000000, 2039280, 1, 1], 'postBalances' => [999995000, 2039280, 1, 1]];
    $mine = [['accountIndex' => 1, 'mint' => API_USDC, 'owner' => I_ME, 'uiTokenAmount' => ['amount' => '5000000', 'decimals' => 6]]];
    $keys = [I_ME, API_USDC, I_OTHER, T_SPL];
    $titles = fn(array $out) => array_column($out['body']['flags'], 'title');

    $approve = t_check(t_tx($keys, [[3, [1, 2, 0], "\4" . pack('P', 1)]]), $same + ['preTokenBalances' => $mine, 'postTokenBalances' => $mine]);
    assert_same(['danger', ['Lets someone else spend your tokens']], [$approve['body']['verdict'], $titles($approve)]);
    $undone = t_check(t_tx($keys, [[3, [1, 2, 0], "\4" . pack('P', 1)], [3, [1, 0], "\5"]]), $same + ['preTokenBalances' => $mine, 'postTokenBalances' => $mine]);
    assert_same('preview', $undone['body']['verdict'], 'taken back in the same transaction');

    $give = t_check(t_tx($keys, [[3, [1, 0], "\6\2\1" . precheck_b58(I_OTHER)]]), $same + ['preTokenBalances' => $mine, 'postTokenBalances' => $mine]);
    assert_same(['danger', ['Gives away one of your token accounts']], [$give['body']['verdict'], $titles($give)]);
    assert_same(I_OTHER, $give['body']['flags'][0]['address']);
    assert_not_contains('No tokens', $give['body']['text'], 'unchanged balances are not reassurance');

    $sys = ['preBalances' => [1000000000, 1], 'postBalances' => [999995000, 1]];
    $assign = t_check(t_tx([I_ME, I_SYS], [[1, [0], pack('V', 1) . precheck_b58(I_OTHER)]]), $sys);
    assert_same(['danger', ['Hands over control of your wallet']], [$assign['body']['verdict'], $titles($assign)]);
    // the same thing done from inside another program, and in a run that fails
    $inner = t_check(t_tx([I_ME, T_JUP6], [[1, [0], 'x']]), $sys + ['err' => ['InstructionError' => [0, ['Custom' => 1]]], 'innerInstructions' => [['index' => 0, 'instructions' => [['programId' => I_SYS, 'parsed' => ['type' => 'assign', 'info' => ['account' => I_ME, 'owner' => I_OTHER]]]]]]]);
    assert_same(['danger', 'Do not sign this'], [$inner['body']['verdict'], $inner['body']['title']]);

    $stake = t_check(t_tx([I_ME, I_OTHER, STAKE_PROGRAM], [[2, [1, 0], pack('V', 1) . precheck_b58(I_OTHER) . pack('V', 0)]]), ['preBalances' => [9, 9, 1], 'postBalances' => [9, 9, 1]]);
    assert_same(['danger', ['Hands over staked SOL']], [$stake['body']['verdict'], $titles($stake)]);
});

test('the preview says what moves and never calls anything safe', function (): void {
    t_tokens();
    $keys = [I_ME, I_OTHER, I_SYS];
    $ix = [[2, [0, 1], "\2\0\0\0" . pack('P', 3000000000)]];
    $sent = t_check(t_tx($keys, $ix, 1), ['preBalances' => [5000005000, 0, 1], 'postBalances' => [2000000000, 3000000000, 1]]);
    assert_same(['preview', 'You would send 3 SOL.'], [$sent['body']['verdict'], $sent['body']['text']]);
    assert_same('You would get nothing back', $sent['body']['flags'][0]['title']);
    assert_same(300.0, $sent['body']['changes'][0]['usd']);
    assert_same(1, count($sent['body']['flows']));

    $empty = t_check(t_tx($keys, $ix), ['preBalances' => [3000005000, 0, 1], 'postBalances' => [0, 3000000000, 1]]);
    assert_same('danger', $empty['body']['verdict'], 'takes everything');

    $token = fn(string $amount) => [['accountIndex' => 1, 'mint' => API_USDC, 'owner' => I_ME, 'uiTokenAmount' => ['amount' => $amount, 'decimals' => 6]]];
    $bad = t_check(t_tx($keys, $ix), ['preBalances' => [5000005000, 0, 1], 'postBalances' => [2000000000, 3000000000, 1], 'preTokenBalances' => $token('0'), 'postTokenBalances' => $token('10000000')]);
    assert_same(['danger', 'You would send 3 SOL and receive 10 USDC.'], [$bad['body']['verdict'], $bad['body']['text']]);

    // a node that leaves the balances out must not read as "nothing moves"
    $blind = t_check(t_tx($keys, $ix), ['preBalances' => null, 'postBalances' => null]);
    assert_same('unknown', $blind['body']['verdict']);
    assert_not_contains('No tokens', $blind['body']['text']);
    $short = t_check(t_tx($keys, $ix), ['preBalances' => [1], 'postBalances' => [1]]);
    assert_same('unknown', $short['body']['verdict']);
    $fails = t_check(t_tx($keys, $ix), ['preBalances' => [1, 0, 1], 'postBalances' => [1, 0, 1], 'err' => 'InsufficientFundsForFee']);
    assert_same('fails', $fails['body']['verdict']);
    assert_contains('not a pass', $fails['body']['text']);
    foreach ([$sent, $empty, $bad, $blind, $fails] as $out) {
        assert_same(0, preg_match('/\bsafe\b/i', (string) json_encode($out['body'])));
    }
    assert_same(502, api_precheck(base64_encode(t_tx($keys, $ix)), api_test_ip(), fn() => api_fail('timeout'))['status']);
});

test('profit and loss uses average cost and admits what it cannot see', function (): void {
    t_tokens();
    $rows = [ // newest first, like the node sends them
        t_row(5000, [T_BONK => -50, API_USDC => 100.0]),          // sells 50 for $100
        t_row(4000, [T_BONK => -100, SOL_MINT => 1.0]),           // sells 100 for 1 SOL = $150
        t_row(3000, [T_BONK => 100, API_USDC => -200.0]),         // buys 100 at $2
        t_row(2000, [T_BONK => 100, SOL_MINT => -1.0]),           // buys 100 for 1 SOL = $100
        t_row(1000, [T_BONK => 7, SOL_MINT => -5.0], ['transactionError' => ['x' => 1]]),
    ];
    $trades = wallet_trades($rows, I_ME);
    assert_same(4, count($trades), 'failed transactions moved nothing');
    assert_same([SOL_MINT => 1.0], $trades[0]['out'], 'the fee is not part of the price');
    $sol = [SOL_MINT => [2000 => 100.0, 4000 => 150.0]];
    $row = pnl_book($trades, $sol)[T_BONK];
    // average cost $1.50: 150 − 150 on the first sale, 100 − 75 on the second
    assert_same([50.0, 75.0, 300.0, 25.0, false], [$row['units'], $row['cost'], $row['spent'], $row['realized'], $row['partial']]);
    $gift = pnl_book(wallet_trades([t_row(9000, [T_BONK => -10, API_USDC => 40.0]), t_row(8000, [T_BONK => 10])], I_ME), []);
    assert_same([0.0, true], [$gift[T_BONK]['realized'], $gift[T_BONK]['partial']], 'a received token has no known cost');

    $rpc = fn(string $m, array $p) => api_ok(['value' => ($p[1]['programId'] ?? '') !== T_SPL ? [] : [['account' => ['data' => ['parsed' => ['info' => ['mint' => T_BONK, 'tokenAmount' => ['amount' => '50000000', 'decimals' => 6]]]]]]]]);
    $past = fn(string $url) => ['coins' => ['solana:' . SOL_MINT => ['prices' => [['timestamp' => 2000, 'price' => 100.0], ['timestamp' => 4000, 'price' => 150.0]]]]];
    $body = api_pnl(I_ME, api_test_ip(), $rpc, fn() => $rows, fn() => [T_BONK => ['usdPrice' => 3.0]], $past, 6000)['body'];
    assert_same(['50', 150.0, 75.0], [$body['tokens'][0]['held'], $body['tokens'][0]['value'], $body['tokens'][0]['open']]);
    assert_same(502, api_pnl(I_ME, api_test_ip(), $rpc, fn() => null, now: 1)['status']);
});

test('money in a perps account stays in the portfolio', function (): void {
    // a mistyped program address once kept every Jupiter Perps trade invisible
    assert_same(['jup', 'gum'], array_map(fn($p) => perps_venue_of(['instructions' => [['programId' => $p]]]), ['PERPHjGBqRHArX4DySjwM6UJHiR3sWAatqfdBS2qQJu', 'BankK1Y7HK6ZYmPorzAuUNk1TbJixDFQnqfWnP7HNmFZ']));
    assert_same([500.0], perps_levels([], 500.0));
    assert_same([0.0, 100.0], perps_levels([-100.0], 130.0), 'opened from empty, then grew');
    assert_same([0.0, 100.0, 0.0], perps_levels([-100.0, 150.0], 0.0), 'closed at a profit');
    assert_same([0.0, 40.0, 0.0], perps_levels([-100.0, 40.0], 0.0), 'closed at a loss');
    assert_same([300.0, 200.0], perps_levels([100.0], 200.0), 'money that was already there');
    t_tokens();
    $rpc = fn(string $m) => $m === 'getAccountInfo' ? api_ok(['value' => ['lamports' => 1000000000]]) : api_ok(['value' => []]);
    $deposit = ['signature' => 'd', 'timestamp' => 1700000000, 'accountData' => [['account' => I_ME, 'nativeBalanceChange' => -4000000000]], 'tokenTransfers' => [], 'instructions' => [['programId' => PERPS_GUM]]];
    $perps = fn(bool $down = false) => fn() => ['body' => ['venue_usd' => ['gum' => 200.0], 'errors' => ['gum' => $down]]];
    $body = api_portfolio_history(I_ME, api_test_ip(), $rpc, fn() => [SOL_MINT => ['usdPrice' => 50.0]], fn() => [$deposit], 1700000100, $perps())['body'];
    assert_same([250.0, 250.0], array_column($body['points'], 'usd'), 'a deposit is not a loss');
    assert_same(true, $body['perps']);
    assert_same(false, api_portfolio_history(I_ME, api_test_ip(), $rpc, fn() => [SOL_MINT => ['usdPrice' => 50.0]], fn() => [$deposit], 1700000100, $perps(true))['body']['perps']);
});

test('live mode starts from now, then hands over only what is new', function (): void {
    t_tokens();
    $sig = fn(string $c) => str_repeat($c, 88);
    $list = api_ok([['signature' => $sig('3')], ['signature' => $sig('2')], ['signature' => $sig('1')]]);
    $tx = i_tx([I_ME, I_OTHER], [], ['preBalances' => [3000005000, 0], 'postBalances' => [1000000000, 2000000000]]);
    $rpc = api_rpc_fake(['getSignaturesForAddress' => $list, 'getTransaction' => $tx + ['error' => null]]);
    $ask = fn(string $after, callable $r) => api_live(I_ME, $after, api_test_ip(), $r, fn() => [SOL_MINT => ['usdPrice' => 10.0]], fn() => []);
    assert_same([$sig('3'), []], [$ask('', $rpc)['body']['latest'], $ask('', $rpc)['body']['txs']]);
    $body = $ask($sig('1'), $rpc)['body'];
    assert_same([$sig('2'), $sig('3')], array_column($body['txs'], 'signature'));
    assert_same([true, '2', 20.0], [$body['txs'][0]['moves'][0]['sent'], $body['txs'][0]['moves'][0]['amount'], $body['txs'][0]['moves'][0]['usd']]);
    $early = $ask($sig('1'), api_rpc_fake(['getSignaturesForAddress' => $list, 'getTransaction' => api_fail('not-found')]))['body'];
    assert_same([$sig('1'), []], [$early['latest'], $early['txs']], 'not readable yet: ask again from the same place');
    assert_same(400, $ask('nope', $rpc)['status']);
});

test('holder links count real payments between holders only', function (): void {
    t_tokens();
    $report = ['topHolders' => [['owner' => I_ME, 'pct' => 5], ['owner' => I_OTHER, 'pct' => 4], ['owner' => 'pool', 'pct' => 9]], 'knownAccounts' => ['pool' => ['name' => 'Orca', 'type' => 'AMM']]];
    $pay = fn(string $sig, string $from, string $to, array $what) => ['signature' => $sig, 'tokenTransfers' => isset($what['mint']) ? [$what + ['fromUserAccount' => $from, 'toUserAccount' => $to]] : [], 'nativeTransfers' => isset($what['mint']) ? [] : [$what + ['fromUserAccount' => $from, 'toUserAccount' => $to]]];
    $asked = [];
    $history = function (string $owner) use (&$asked, $pay): array {
        $asked[] = $owner;
        return [$pay('real', I_ME, I_OTHER, ['mint' => T_BONK, 'tokenAmount' => 5]), $pay('dust', I_OTHER, I_ME, ['amount' => 10]), $pay('fake', I_ME, I_OTHER, ['mint' => 'madeup', 'tokenAmount' => 5]), $pay('pool', I_ME, 'pool', ['mint' => T_BONK, 'tokenAmount' => 5])];
    };
    $body = api_holder_links(T_BONK, api_test_ip(), fn() => $report, null, $history, 1)['body'];
    assert_same([1, 1, 'real', 2], [count($body['links']), $body['links'][0]['count'], $body['links'][0]['signature'], $body['checked']]);
    assert_same([I_ME, I_OTHER], $asked, 'pools are not scanned');
    $both = api_compare(I_ME, I_OTHER, api_test_ip(), $history, fn() => [])['body'];
    assert_same(3, $both['count'], 'the same transaction in both histories counts once');
});

test('the year in review counts days, streaks and months', function (): void {
    t_tokens();
    $day = fn(string $d) => strtotime($d . ' 12:00 UTC');
    $sigs = array_map(fn($d) => ['signature' => $d, 'blockTime' => $day($d), 'err' => null], ['2026-12-03', '2026-03-03', '2026-03-02', '2026-03-01', '2025-12-31']);
    $rows = [t_row($day('2026-03-02'), [T_BONK => 10, API_USDC => -30.0]), t_row($day('2025-12-31'), [T_BONK => 10, API_USDC => -900.0])];
    $ask = fn(int $now) => api_year(I_ME, api_test_ip(), fn() => api_ok($sigs), fn() => $rows, fn() => [API_USDC => ['usdPrice' => 1.0]], $now)['body'];
    $body = $ask($day('2026-12-25'));
    assert_same([2026, 4, 4, 3, true], [$body['year'], $body['tx_count'], $body['active_days'], $body['streak'], $body['complete']]);
    assert_same([3, 1], [$body['months'][2], $body['months'][11]]);
    assert_same([1, 'BONK', 30.0, '2026-03-01'], [$body['swaps'], $body['tokens'][0]['token']['symbol'], $body['biggest']['usd'], $body['first']['signature']]);
    assert_same(2026, $ask($day('2027-01-10'))['year'], 'January looks back');
});

test('alerts: first look is quiet, then real moves and close liquidations are sent once', function (): void {
    t_tokens();
    putenv('SX_ALERTS=' . sys_get_temp_dir() . '/sx-alerts-' . bin2hex(random_bytes(4)));
    $browser = 'https://fcm.googleapis.com/fcm/send/abc';
    $woken = 0;
    $wake = function () use (&$woken): int { $woken++; return 201; };
    foreach (['http://fcm.googleapis.com/x', 'https://evil.example/x', 'https://fcm.googleapis.com.evil.example/x', 'https://127.0.0.1/x', 'https://fcm.googleapis.com:22/x', 'https://a@fcm.googleapis.com/x'] as $bad) {
        assert_same(400, api_alerts(['endpoint' => $bad, 'wallets' => [I_ME]], api_test_ip(), $wake)['status'], $bad);
    }
    assert_same(1, api_alerts(['endpoint' => $browser, 'wallets' => [I_ME, 'junk', ['x']]], api_test_ip(), $wake)['body']['wallets']);
    $read = fn() => api_alert_news(['endpoint' => $browser], api_test_ip())['body']['news'];
    assert_same(['Alerts are on'], array_column($read(), 'title'));
    assert_same([], $read(), 'each message is handed over once');

    $list = [['signature' => 'old']];
    $lamports = 2000000000;
    $rpc = function (string $method) use (&$list, &$lamports): array {
        return $method === 'getSignaturesForAddress' ? api_ok($list) : i_tx([I_ME, I_OTHER], [], ['preBalances' => [5000005000, 0], 'postBalances' => [5000000000 - $lamports, $lamports]]) + ['error' => null];
    };
    $position = ['venue' => 'Jupiter Perps', 'market' => 'SOL', 'side' => 'long', 'key' => 'p', 'entry_price' => 100.0, 'mark_price' => 95.0, 'liq_price' => 90.0];
    $open = [$position];
    $round = function (int $now) use ($rpc, &$open, $wake): void { alerts_round($rpc, function () use (&$open) { return $open; }, $wake, $now, fn() => []); };
    $round(100);
    assert_same([], $read(), 'the first look is quiet');
    array_unshift($list, ['signature' => 'new']);
    $round(130);
    $news = $read();
    assert_same(['Wallet J7eW5qp…yjJfb', 'Sent 2 SOL to 8FnX3xo…bFzLo', '/explorer/tx/new'], [$news[0]['title'], $news[0]['body'], $news[0]['url']]);
    $lamports = 1000;
    array_unshift($list, ['signature' => 'dust']);
    $round(160);
    assert_same([], $read(), 'dust is not news');
    $open = [['mark_price' => 92.0] + $position];
    $round(190);
    assert_contains('close to liquidation: price $92.00, liquidates at $90.00', $read()[0]['body']);
    $round(220);
    $open = null;
    $round(250);
    $open = [['mark_price' => 92.0] + $position];
    $round(280);
    assert_same([], $read(), 'warned once, even across a venue outage');
    assert_same([1.0, 0.5, null], [liquidation_room(['entry_price' => 100.0, 'mark_price' => 100.0, 'liq_price' => 110.0]), liquidation_room($position), liquidation_room(['liq_price' => null] + $position)]);

    alerts_send($browser, ['title' => 'x'], fn() => 410);
    assert_same(false, is_file(alerts_file($browser)), 'a browser that is gone is forgotten');
    $key = alerts_key();
    [$head, $body, $signature] = explode('.', alerts_token($key, $browser, 1000));
    $raw = base64_decode(strtr($signature, '-_', '+/'));
    $int = fn(string $n) => (ord(ltrim($n, "\0")[0]) > 127 ? "\0" : '') . ltrim($n, "\0");
    [$r, $s] = [$int(substr($raw, 0, 32)), $int(substr($raw, 32))];
    $der = "\x02" . chr(strlen($r)) . $r . "\x02" . chr(strlen($s)) . $s;
    assert_same([64, 1], [strlen($raw), openssl_verify("$head.$body", "\x30" . chr(strlen($der)) . $der, openssl_pkey_get_details($key)['key'], OPENSSL_ALGO_SHA256)]);
    assert_same(65, strlen(base64_decode(strtr(alerts_public($key), '-_', '+/'))));
    putenv('SX_ALERTS');
});

test('the new addresses are routed', function (): void {
    foreach (['/api/address/' . I_ME . '/live?after=x' => 'api_live', '/api/address/' . I_ME . '/pnl' => 'api_pnl', '/api/address/' . I_ME . '/year' => 'api_year', '/api/token/' . T_BONK . '/links' => 'api_links', '/api/compare/a/b' => 'api_compare', '/api/precheck' => 'api_precheck', '/api/alerts' => 'api_alerts', '/api/alerts/news' => 'api_alert_news', '/check' => 'check', '/compare' => 'compare', '/compare/a/b' => 'compare'] as $path => $type) {
        assert_same($type, route_for('/explorer' . $path)['type'], $path);
    }
    assert_contains('Check before you sign', og_meta_tags(['type' => 'check', 'id' => ''], []));
});

test('every theme sets the same variables in light and dark', function (): void {
    $css = (string) file_get_contents(__DIR__ . '/../frontend/src/styles/theme.css');
    preg_match('/STYLES = \{(.*?)\}/s', (string) file_get_contents(__DIR__ . '/../frontend/src/lib/theme.ts'), $list);
    preg_match_all('/(\w+): \'/', $list[1], $styles);
    assert_same(5, count($styles[1]));
    $vars = function (string $style, string $mode) use ($css): array {
        assert_same(1, preg_match('/^\[data-style="' . $style . '"\]\[data-mode="' . $mode . '"\] \{(.*?)^\}/ms', $css, $block), "$style $mode");
        preg_match_all('/^  (--[\w-]+):/m', $block[1], $names);
        sort($names[1]);
        return $names[1];
    };
    foreach ($styles[1] as $style) {
        foreach (['light', 'dark'] as $mode) {
            assert_same($vars('neo', 'dark'), $vars($style, $mode), "$style $mode");
        }
    }
});

test('prices are shared between pages and survive a short outage', function (): void {
    $asked = [];
    $up = function (string $url) use (&$asked): array {
        $asked[] = substr($url, strlen(PRICE_URL));
        return ['priceA' => ['usdPrice' => 2], 'priceB' => ['usdPrice' => 3]];
    };
    $down = fn() => null;
    assert_same(['priceA' => 2.0], price_book(['priceA'], $up, 1000));
    assert_same(3.0, price_book(['priceA', 'priceB'], $up, 1030)['priceB']);
    assert_same(['priceA', 'priceB'], $asked, 'a price from half a minute ago is not fetched again');
    assert_same(2.0, price_book(['priceA'], $down, 1500)['priceA'], 'old price while the service is down');
    assert_same([], price_book(['priceA'], $down, 3000), 'but not a very old one');
    assert_same(['priceC' => null], price_book(['priceC'], $up, 3000), 'no price is an answer too');
});

test('known wallets: every address is real, on one list only, and named the same everywhere', function (): void {
    $known = known_wallets();
    $all = [...array_keys($known['exchanges']), ...array_keys($known['hacks']), ...$known['sanctioned']];
    assert_same(count($all), count(array_unique($all)));
    foreach ($all as $address) {
        assert_same(32, strlen((string) precheck_b58($address)), $address);
        assert_same('', token_meta($address)['symbol'] ?? '', $address);
    }
    $binance = '5tzFkiKscXHK5ZXCGbXZxdw7gTjjD1mBwuoFbhUvuAi9';
    assert_same([$binance => 'Binance'], api_labels([$binance], fn() => []));
    assert_same(null, known_risk($binance), 'an exchange is a name, never a warning');
    assert_same(null, known_risk(I_ME));
});

test('a flagged wallet warns in a transaction, but not twice on its own page', function (): void {
    $thief = (string) array_key_first(known_wallets()['hacks']);
    $raw = ['result' => ['meta' => [], 'transaction' => ['message' => ['accountKeys' => [['pubkey' => I_ME, 'signer' => true], ['pubkey' => $thief, 'signer' => false]], 'instructions' => []]]]];
    $flags = scam_flags([$raw], I_ME);
    assert_same(['Named in a hack report', [$thief]], [$flags[0]['title'], $flags[0]['addresses']]);
    assert_same([], scam_flags([$raw], $thief));
});

test('share cards say what happened and always fit', function (): void {
    t_tokens();
    $facts = ['success' => true, 'signers' => [I_ME], 'fee' => '0.000005', 'time' => 1767000000, 'instructions' => [], 'flows' => [
        ['from' => I_ME, 'to' => I_OTHER, 'mint' => SOL_MINT, 'amount' => '1.5'], ['from' => I_OTHER, 'to' => I_ME, 'mint' => T_BONK, 'amount' => '1234567.891'],
    ]];
    $GLOBALS['sx_price_fetcher'] = fn() => [SOL_MINT => ['usdPrice' => 100.0]];
    $swap = card_tx('x', $facts);
    assert_same(['Swapped 1.5 SOL for 1.23M BONK', '$150.00', false], [$swap['title'], $swap['stats']['Value today'], $swap['app']]);
    assert_same('Sent 1.5 SOL to ' . sol_short(I_OTHER), card_tx('x', ['flows' => [$facts['flows'][0]]] + $facts)['title']);
    $failed = card_tx('x', ['success' => false, 'flows' => [], 'why' => null] + $facts);
    assert_same([true, []], [$failed['bad'], $failed['lanes']]);
    foreach ([$swap, $failed] as $card) {
        assert_same([1200, 630], array_slice(getimagesizefromstring(card_draw($card)->png()), 0, 2));
    }
    unset($GLOBALS['sx_price_fetcher']);
    assert_same(['0.00001234', '0.05', '999.5', '12,346', '2.5M', '0'], array_map('card_number', [0.00001234, 0.05, 999.5, 12345.6, 2.5e6, 0]));
    assert_true(card_width(card_fit(str_repeat('wide words ', 40), 34, 700), 34) <= 700);
    assert_same(2, count(card_lines(str_repeat('word ', 60), 23, 400, 2, 'text')));
});
