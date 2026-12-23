<?php
declare(strict_types=1);

test('long chart ranges come from coingecko as price points', function (): void {
    $seen = '';
    $http = function (string $url, int $ttl) use (&$seen) {
        $seen = $url;
        return ['prices' => [[1798016400000, 2.5], [1798012800000, 2.0]]];
    };
    $out = api_token_chart(API_USDC, '1y', $http);
    assert_same(200, $out['status']);
    assert_contains('/coins/solana/contract/' . API_USDC . '/market_chart?vs_currency=usd&days=365', $seen);
    assert_same([1798012800, 1798016400], array_column($out['body']['points'], 't'));
    assert_same(2.5, $out['body']['points'][1]['c']);
    api_token_chart(API_USDC, '30d', $http);
    assert_contains('days=30', $seen);
    assert_same(502, api_token_chart(API_USDC, '30d', fn($u, $t) => null)['status']);
});

test('a keyed rpc is tried first and the public ones stay as backup', function (): void {
    putenv('SX_RPC_URL=https://keyed.example/?api-key=secret');
    assert_same('https://keyed.example/?api-key=secret', rpc_endpoints()[0]);
    assert_same(3, count(rpc_endpoints()));
    putenv('SX_RPC_URL=http://insecure.example');
    assert_same(2, count(rpc_endpoints()));
    putenv('SX_RPC_URL');
});

test('a briefly rate limited node is asked once more', function (): void {
    $calls = 0;
    $out = rpc_call('getSlot', [], 0, function () use (&$calls) {
        return ++$calls <= 2 ? ['error' => '429'] : ['result' => 7];
    });
    assert_same(['result' => 7, 'error' => null], $out);
    $calls = 0;
    rpc_call('getSlot', [], 0, function () use (&$calls) { $calls++; return ['error' => '429']; });
    assert_same(4, $calls);
    $calls = 0;
    rpc_call('getSlot', [], 0, function () use (&$calls) { $calls++; return ['error' => 'timeout']; });
    assert_same(2, $calls, 'a timeout already took too long to repeat');
});
