<?php
declare(strict_types=1);

test('the chart rounds its time to 8 seconds so polls share a cache entry', function (): void {
    $urls = [];
    $http = function (string $url, int $ttl) use (&$urls) { $urls[] = $url; return ['candles' => []]; };
    api_token_chart(API_USDC, '1y', $http);
    api_token_chart(API_USDC, '1y', $http);
    preg_match('/to=(\d+)/', $urls[0], $a); preg_match('/to=(\d+)/', $urls[1], $b);
    assert_same(0, ((int) $a[1]) % 8000, 'to is a whole 8 seconds in ms');
    assert_same(true, abs((int) $a[1] - (int) $b[1]) <= 8000);
    assert_contains('interval=1_DAY', $urls[0]);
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
