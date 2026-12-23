<?php
declare(strict_types=1);

test('token permissions and reclaimable empty accounts', function (): void {
    $account = fn(string $key, string $amount, array $info = [], int $lamports = 2000000) => ['pubkey' => $key, 'account' => ['lamports' => $lamports, 'data' => ['parsed' => ['info' => $info + ['mint' => API_USDC, 'state' => 'initialized', 'tokenAmount' => ['amount' => $amount, 'decimals' => 6]]]]]];
    $out = token_health([
        $account('spender', '5000000', ['delegate' => I_OTHER, 'delegatedAmount' => ['amount' => '1000000', 'decimals' => 6]]),
        $account('used-up', '5000000', ['delegate' => I_OTHER, 'delegatedAmount' => ['amount' => '0', 'decimals' => 6]]),
        $account('empty', '0'),
        $account('frozen', '0', ['state' => 'frozen']),
        $account('theirs', '0', ['closeAuthority' => I_OTHER]),
        $account('fees', '0', ['extensions' => [['extension' => 'transferFeeAmount', 'state' => ['withheldAmount' => 5]]]]),
    ], I_ME);
    assert_same([['account' => 'spender', 'mint' => API_USDC, 'delegate' => I_OTHER, 'amount' => '1']], $out['permissions']);
    assert_same(['count' => 1, 'sol' => '0.002'], $out['empty']);
});

test('latest signatures for the since-last-visit counts', function (): void {
    $rpc = api_rpc_fake(['getSignaturesForAddress' => api_ok([['signature' => 'a', 'blockTime' => 9]])]);
    assert_same([9], api_latest(ADDR, '10.9.8.1', $rpc)['body']['times']);
});

test('transaction of the day is the largest sol move, ignoring votes and failures', function (): void {
    api_seed_tokens();
    $tx = fn(string $sig, int $sol, array $keys = [], mixed $err = null) => ['transaction' => ['signatures' => [$sig], 'accountKeys' => array_map(fn($k) => ['pubkey' => $k], $keys)],
        'meta' => ['err' => $err, 'preBalances' => [$sol * 1000000000, 0], 'postBalances' => [0, $sol * 1000000000]]];
    $calls = 0;
    $rpc = function (string $method) use ($tx, &$calls): array {
        if ($method === 'getSlot') {
            return ['result' => 500, 'error' => null];
        }
        $calls++;
        return ['result' => ['transactions' => [$tx('small', 5), $tx('vote', 900, ['Vote111111111111111111111111111111111111111']), $tx('failed', 800, [], ['x']), $tx('big', 70)]], 'error' => null];
    };
    $body = api_daily($rpc, fn() => [SOL_MINT => ['usdPrice' => 50.0]], '2026-01-01')['body'];
    assert_same(['big', '70', 3500.0], [$body['signature'], $body['sol'], $body['usd']]);
    $before = $calls;
    api_daily($rpc, null, '2026-01-01');
    assert_same($before, $calls, 'one pick a day');
    assert_same(502, api_daily(api_rpc_fake(['getSlot' => api_fail('offline')]), null, '2026-01-02')['status']);
});

test('learn articles get their own title for search engines', function (): void {
    assert_same(['type' => 'learn', 'id' => 'why-swaps-fail'], route_for('/explorer/learn/why-swaps-fail'));
    assert_same(['type' => 'learn', 'id' => ''], route_for('/explorer/learn'));
    $meta = og_meta_tags(['type' => 'learn', 'id' => 'why-swaps-fail'], ['HTTP_HOST' => 'jaeswift.xyz', 'REQUEST_URI' => '/explorer/learn/why-swaps-fail']);
    assert_contains('<title>Why do Solana swaps fail?', $meta);
});
