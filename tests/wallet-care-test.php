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

function d_tx(string $sig, int $sol, array $keys = [], mixed $err = null): array
{
    return ['transaction' => ['signatures' => [$sig], 'accountKeys' => array_map(fn($k) => ['pubkey' => $k], $keys)],
        'meta' => ['err' => $err, 'preBalances' => [$sol * 1000000000, 0], 'postBalances' => [0, $sol * 1000000000]]];
}

test('transaction of the day is the biggest large transfer found today', function (): void {
    $pages = ['', '&before=42'];
    $urls = [];
    $get = function (string $url) use (&$urls) {
        $urls[] = $url;
        if (!str_contains($url, 'farbeamlabs.com/api/v1/transfers?chain=solana')) return null;
        if (!str_contains($url, 'before=')) return ['data' => [['tx' => 'a', 'usd' => 200000, 'amount' => 200000, 'token' => 'USDC', 'ts' => '2026-01-01T10:00:00.000Z'], ['tx' => 'b', 'usd' => 950000.5, 'amount' => 950000.5, 'token' => 'USDC', 'ts' => '2026-01-01T11:00:00.000Z']], 'meta' => ['next_cursor' => 42]];
        return ['data' => [['tx' => 'old', 'usd' => 9000000, 'amount' => 9000000, 'token' => 'USDC', 'ts' => '2025-12-31T23:00:00.000Z']], 'meta' => ['next_cursor' => 41]];
    };
    $calls = 0;
    $rpc = function () use (&$calls): array { $calls++; return ['result' => [], 'error' => null]; };
    $body = api_daily($rpc, null, '2026-01-01', $get)['body'];
    assert_same(['b', 950000.5, 'USDC'], [$body['signature'], $body['usd'], $body['symbol']]);
    assert_contains('min_usd=100000', $urls[0]);
    assert_contains('before=42', $urls[1] ?? '');
    assert_same(0, $calls, 'the node is not touched when the feed answers');
    api_daily($rpc, null, '2026-01-01', $get);
    assert_same(0, $calls, 'one pick a day');
});

test('transaction of the day falls back to a block sample when the feed is down', function (): void {
    api_seed_tokens();
    $rpc = function (string $method) {
        if ($method === 'getSlot') return ['result' => 500, 'error' => null];
        return ['result' => ['transactions' => [d_tx('small', 5), d_tx('vote', 900, ['Vote111111111111111111111111111111111111111']), d_tx('failed', 800, [], ['x']), d_tx('big', 70)]], 'error' => null];
    };
    $body = api_daily($rpc, fn() => [SOL_MINT => ['usdPrice' => 50.0]], '2026-01-02', fn() => null)['body'];
    assert_same(['big', '70', 'SOL', 3500.0], [$body['signature'], $body['amount'], $body['symbol'], $body['usd']]);
    assert_same(502, api_daily(api_rpc_fake(['getSlot' => api_fail('offline')]), null, '2026-01-03', fn() => null)['status']);
});

test('learn articles get their own title for search engines', function (): void {
    assert_same(['type' => 'learn', 'id' => 'why-swaps-fail'], route_for('/explorer/learn/why-swaps-fail'));
    assert_same(['type' => 'learn', 'id' => ''], route_for('/explorer/learn'));
    $meta = og_meta_tags(['type' => 'learn', 'id' => 'why-swaps-fail'], ['HTTP_HOST' => 'jaeswift.xyz', 'REQUEST_URI' => '/explorer/learn/why-swaps-fail']);
    assert_contains('<title>Why do Solana swaps fail?', $meta);
});
