<?php
declare(strict_types=1);

const L_BANK = '3huamNpghPSPbgQSLX56B18Sj1hq5SE4KGxwTvhwJGnC';
const L_SIG = '5VERv8NMvzbJMEkV8xnrLkEaWRtSz9CosKDYjCJjBRnbJLgp8uirBgmQpjKhoR4tjF3ZpRzrFmBV6UjKdiSZkQUW';

function l_row(string $sig, int $t, string $from, string $to, float $amount, string $mint = TRANSFER_SOL): array
{
    return ['signature' => $sig, 'blockTime' => $t, 'fromUserAccount' => $from, 'toUserAccount' => $to, 'mint' => $mint, 'uiAmount' => (string) $amount];
}

function l_parsed(string $sig, int $t, float $sol, float $usdc, array $more = []): array
{
    return $more + ['signature' => $sig, 'timestamp' => $t, 'fee' => 5000, 'feePayer' => I_ME, 'transactionError' => null, 'accountData' => [
        ['account' => I_ME, 'nativeBalanceChange' => (int) round($sol * 1e9) - 5000],
        ['account' => 'ata', 'tokenBalanceChanges' => [['userAccount' => I_ME, 'tokenAccount' => 'ata', 'mint' => API_USDC, 'rawTokenAmount' => ['tokenAmount' => (string) round($usdc * 1e6), 'decimals' => 6]]]],
    ]];
}

test('a question only gets through as known words and real dates', function (): void {
    $plan = ask_plan('Sure! {"find":"first","action":"bought","token":" BONK ","who":null,"since":"2026-02-31","until":"2026-02-28","run":"rm"}');
    assert_same(['find' => 'first', 'action' => 'bought', 'token' => 'BONK', 'who' => null, 'since' => null, 'until' => '2026-02-28'], $plan);
    assert_same(null, ask_plan('{"find":"delete everything"}'));
    assert_same(null, ask_plan('no idea'));
});

test('ask this wallet answers from transactions, not from the writer', function (): void {
    api_seed_tokens();
    $txs = ['buy' => l_parsed('buy', 1700000000, -2, 100), 'pay' => l_parsed('pay', 1690000000, 0, 40), 'send' => l_parsed('send', 1710000000, 0, -30)];
    $calls = [];
    $rpc = api_rpc_fake(['getTransfersByAddress' => api_ok(['data' => [l_row('pay', 1690000000, I_OTHER, I_ME, 40, API_USDC), l_row('buy', 1700000000, I_OTHER, I_ME, 100, API_USDC), l_row('send', 1710000000, I_ME, I_OTHER, 30, API_USDC)]])], $calls);
    $ask = fn(string $plan) => api_ask(I_ME, 'x', api_test_ip(), $rpc, fn() => ['text' => $plan], fn(array $s) => array_values(array_intersect_key($txs, array_flip($s))), fn() => [API_USDC => ['usdPrice' => 1.0]])['body'];
    $first = $ask('{"find":"first","action":"bought","token":"usdc"}');
    assert_same('The first time it bought USDC was 14 November 2023. Swapped 2 SOL for 100 USDC.', $first['answer']);
    assert_same('buy', $first['evidence'][0]['signature'], 'a payment received is not a purchase');
    assert_same(API_USDC, $calls[0][1][1]['mint']);
    assert_same('In total it received 40 USDC, over 1 transaction. That is worth $40.00 at today’s prices.', $ask('{"find":"total","action":"received","token":"USDC"}')['answer']);
    assert_same('It moved USDC 3 times.', $ask('{"find":"count","action":"any","token":"USDC"}')['answer']);
    assert_same('We found no transaction where it sent USDC to Binance.', $ask('{"find":"total","action":"sent","token":"USDC","who":"Binance"}')['answer'], 'the other side is part of the answer');
    assert_contains('do not know a verified token called “NOPE”', $ask('{"find":"last","action":"sold","token":"NOPE"}')['answer']);
    assert_contains('only answer questions about what this wallet did', $ask('{"find":"unsupported"}')['answer']);
    assert_same(400, api_ask(I_ME, str_repeat('a', 201), api_test_ip())['status']);
});

function l_state(int $t, int $lamports, array $pre, array $post): array
{
    $side = fn(array $list) => array_map(fn($i, $amount) => ['accountIndex' => $i, 'owner' => I_ME, 'mint' => API_USDC, 'uiTokenAmount' => ['uiAmountString' => (string) $amount]], array_keys($list), $list);
    return ['blockTime' => $t, 'transaction' => ['message' => ['accountKeys' => [['pubkey' => I_ME], ['pubkey' => 'one'], ['pubkey' => 'two']]]], 'meta' => ['postBalances' => [$lamports, 0, 0], 'preTokenBalances' => $side($pre), 'postTokenBalances' => $side($post)]];
}

test('time machine reads the balances the last transactions before that day left behind', function (): void {
    api_seed_tokens();
    $day = gmmktime(0, 0, 0, 5, 3, 2026);
    // newest first: account two was closed after holding 7, account one still had 50
    $calls = [];
    $rpc = api_rpc_fake(['getTransactionsForAddress' => api_ok(['data' => [l_state($day, 3000000000, [2 => 7], []), l_state($day - 9, 9000000000, [], [1 => 50, 2 => 7])]])], $calls);
    $body = api_at(I_ME, '2026-05-03', api_test_ip(), $rpc, fn() => [SOL_MINT => ['usdPrice' => 60.0], API_USDC => ['usdPrice' => 1.0]], fn() => ['coins' => ['solana:' . SOL_MINT => ['prices' => [['timestamp' => $day + 86000, 'price' => 100.0]]]]], $day + 9999999)['body'];
    assert_same([[SOL_MINT, 3.0, 300.0, 180.0], [API_USDC, 50.0, 50.0, 50.0]], array_map(fn($h) => [$h['token']['mint'], $h['amount'], $h['then_usd'], $h['now_usd']], $body['holdings']));
    assert_same([350.0, 230.0, true], [$body['then_usd'], $body['now_usd'], $body['complete']]);
    assert_same($day + 86399, $calls[0][1][1]['filters']['blockTime']['lte']);
    foreach (['2026-13-01', 'soon', '2999-01-01'] as $bad) {
        assert_same(400, api_at(I_ME, $bad, api_test_ip(), $rpc)['status'], $bad);
    }
});

test('weekly summary adds up both ways and points out what is odd', function (): void {
    api_seed_tokens();
    $now = 1790000000;
    // Approve (4) for 1 token from the wallet's own account to a stranger
    $approve = ['instructions' => [['programId' => TOKEN_PROGRAMS[0], 'accounts' => ['ata', I_OTHER, I_ME], 'data' => perps_b58(chr(4) . pack('P', 1))]]];
    $rows = [l_parsed('a', $now - 50, 0, 25, $approve), l_parsed('b', $now - 90000, 0, -10), l_parsed('c', $now - 90001, -1, 60), l_parsed('old', $now - 8 * 86400, 0, 999)];
    $body = api_week(I_ME, api_test_ip(), fn() => $rows, fn() => [API_USDC => ['usdPrice' => 1.0], SOL_MINT => ['usdPrice' => 60.0]], null, $now)['body'];
    assert_same([3, 1, 25.0, 10.0], [$body['tx_count'], $body['swaps'], $body['in_usd'], $body['out_usd']]);
    assert_same([25.0, 10.0], [$body['days'][6]['in'], $body['days'][5]['out']]);
    assert_same(['Gave another address permission to spend its tokens', 'a'], [$body['odd'][0]['title'], $body['odd'][0]['signature']]);
    $page = fn(int $count) => api_week(I_ME, api_test_ip(), fn() => array_map(fn($i) => ['signature' => 's' . $i, 'timestamp' => $now - 60 - $i], range(1, $count)), fn() => [], null, $now)['body']['more'];
    assert_same([true, false], [$page(200), $page(199)], 'a read that broke off after two full pages says so');
});

test('following stolen money through a swap to an exchange', function (): void {
    api_seed_tokens();
    $tx = ['blockTime' => 100, 'transaction' => ['message' => ['accountKeys' => [['pubkey' => I_ME, 'signer' => true], ['pubkey' => I_OTHER]], 'instructions' => []]], 'meta' => ['err' => null, 'fee' => 0, 'preBalances' => [9000000000, 0], 'postBalances' => [1000000000, 8000000000]]];
    $moves = [I_OTHER => [l_row('swap', 200, I_OTHER, ADDR, 8), l_row('swap', 200, ADDR, I_OTHER, 480, API_USDC), l_row('out', 5000, I_OTHER, L_BANK, 480, API_USDC)]];
    $rpc = fn(string $method, array $params) => $method === 'getTransaction' ? api_ok($tx) : api_ok(['data' => $moves[$params[0]] ?? []]);
    $body = api_trace(I_ME, L_SIG, api_test_ip(), $rpc, fn() => [], null, 1)['body'];
    assert_same([[I_ME, I_OTHER, '8'], [I_OTHER, I_OTHER, '8'], [I_OTHER, L_BANK, '480']], array_map(fn($h) => [$h['from'], $h['to'], $h['amount']], $body['hops']));
    assert_same('480', $body['hops'][1]['swap']['amount']);
    assert_same([[L_BANK, 'exchange', '480']], array_map(fn($e) => [$e['address'], $e['reason'], $e['amount']], $body['ends']));
    $held = api_trace(I_ME, L_SIG, api_test_ip(), fn(string $m) => $m === 'getTransaction' ? api_ok($tx) : api_ok(['data' => []]), fn() => [], null, 1)['body'];
    assert_same('held', $held['ends'][0]['reason']);
});

test('sent money leaves out swaps and rent', function (): void {
    api_seed_tokens();
    $rpc = api_rpc_fake(['getTransfersByAddress' => api_ok(['data' => [l_row('paid', 9, I_ME, I_OTHER, 2), l_row('swap', 8, I_ME, I_OTHER, 1), l_row('swap', 8, I_OTHER, I_ME, 60, API_USDC), l_row('rent', 7, I_ME, I_OTHER, 0.002)]])]);
    $body = api_sent(I_ME, api_test_ip(), $rpc, fn() => [SOL_MINT => ['usdPrice' => 60.0]])['body'];
    assert_same([['paid', '2 SOL', 120.0]], array_map(fn($s) => [$s['signature'], $s['text'], $s['usd']], $body['sends']));
});

test('what was sold is compared with its price today', function (): void {
    $sold = pnl_sold([['t' => 7200, 'signature' => 'a', 'in' => [SOL_MINT => 2.0], 'out' => ['meme' => 100.0]], ['t' => 7200, 'signature' => 'b', 'in' => [], 'out' => ['meme' => 5.0]]], [SOL_MINT => [7200 => 50.0]]);
    assert_same(['meme' => ['units' => 100.0, 'got' => 100.0, 'sales' => 1]], $sold, 'sending tokens away is not a sale');
});
