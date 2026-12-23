<?php
declare(strict_types=1);

test('a cached answer is returned without a second call', function (): void {
    $calls = 0;
    $fetch = function ($endpoint, $body) use (&$calls) { $calls++; return ['result' => ['ok' => 1]]; };
    rpc_call('getBalance', ['A'], 60, $fetch);
    rpc_call('getBalance', ['A'], 60, $fetch);
    assert_same(1, $calls);
});

test('the next endpoint is tried when one fails', function (): void {
    $seen = [];
    $fetch = function ($endpoint) use (&$seen) {
        $seen[] = $endpoint;
        return count($seen) === 1 ? ['error' => 'timeout'] : ['result' => ['ok' => 1]];
    };
    $out = rpc_call('getBalance', ['B'], 0, $fetch);
    assert_same(null, $out['error']);
    assert_same(2, count($seen));
});

test('a rate limited reply from every endpoint is typed', function (): void {
    $out = rpc_call('getBalance', ['C'], 0, fn() => ['error' => '429']);
    assert_same('rate-limited', $out['error']);
});

test('a null result is not-found, not an error', function (): void {
    $out = rpc_call('getBlock', [1], 0, fn() => ['result' => null]);
    assert_same('not-found', $out['error']);
});

test('a method level rpc error is typed, not retried forever', function (): void {
    $seen = 0;
    $out = rpc_call('getTransaction', ['D'], 0, function () use (&$seen) {
        $seen++;
        return ['error' => ['code' => -32602, 'message' => 'Invalid params']];
    });
    assert_same('rpc:Invalid params', $out['error']);
    assert_same(1, $seen);
});

/** Answers with the given replies in endpoint order, starting over on a retry. */
function rpc_replies(array ...$replies): callable
{
    $i = 0;
    return function () use ($replies, &$i): array {
        return $replies[$i++ % count($replies)];
    };
}

test('a refusing endpoint is not overruled by a later method error', function (): void {
    $refusal = ['error' => ['code' => -32602, 'message' => 'Request blocked']];
    $out = rpc_call('getTransaction', ['E'], 0, rpc_replies(['error' => 'forbidden'], $refusal));
    assert_same(['result' => null, 'error' => 'forbidden'], $out);
    $retryable = ['error' => ['code' => -32005, 'message' => 'Node is unhealthy']];
    $out = rpc_call('getTransaction', ['E'], 0, rpc_replies(['error' => '429'], $retryable));
    assert_same('rate-limited', $out['error']);
});

test('a null result after a failed endpoint is not not-found', function (): void {
    foreach (['timeout' => 'timeout', 'offline' => 'offline', '429' => 'rate-limited', 'malformed' => 'malformed', 'forbidden' => 'forbidden'] as $failure => $typed) {
        $out = rpc_call('getTransaction', ['F'], 0, rpc_replies(['error' => (string) $failure], ['result' => null]));
        assert_same(['result' => null, 'error' => $typed], $out);
    }
    assert_same('malformed', rpc_call('getTransaction', ['F'], 0, rpc_replies([], ['result' => null]))['error']);
});

test('a later endpoint still answers after a forbidden one', function (): void {
    $out = rpc_call('getTransaction', ['G'], 0, rpc_replies(['error' => 'forbidden'], ['result' => ['ok' => 1]]));
    assert_same(['result' => ['ok' => 1], 'error' => null], $out);
});

test('cache pruning keeps the newest files under the cap', function (): void {
    $dir = rpc_cache_dir();
    if (!is_dir($dir)) {
        mkdir($dir, 0775, true);
    }
    for ($i = 0; $i < 3; $i++) {
        $file = $dir . '/rpc-prune-' . $i . '.json';
        file_put_contents($file, str_repeat('x', 1024 * 1024));
        touch($file, time() - (100 - $i));
    }
    $before = count(glob($dir . '/rpc-prune-*.json'));
    assert_same(3, $before);
    rpc_cache_prune(2 * 1024 * 1024);
    $left = glob($dir . '/rpc-prune-*.json');
    assert_same(1, count($left));
    assert_contains('rpc-prune-2.json', $left[0]);
});
