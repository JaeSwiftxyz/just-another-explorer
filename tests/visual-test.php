<?php
declare(strict_types=1);

test('flows pair who sent with who received, merging wrapped sol', function (): void {
    $bal = fn(int $i, string $owner, string $mint, string $amount) => ['accountIndex' => $i, 'owner' => $owner, 'mint' => $mint, 'uiTokenAmount' => ['amount' => $amount, 'decimals' => 6]];
    $raw = i_tx([I_ME, I_OTHER, 'tokenacct'], [], [
        'preBalances' => [5000005000, 0, 2039280],
        'postBalances' => [1000000000, 4000000000, 2039280],
        'preTokenBalances' => [$bal(2, I_OTHER, API_USDC, '427000000')],
        'postTokenBalances' => [$bal(2, I_ME, API_USDC, '427000000')],
    ]);
    assert_same([
        ['from' => I_ME, 'to' => I_OTHER, 'mint' => SOL_MINT, 'amount' => '4'],
        ['from' => I_OTHER, 'to' => I_ME, 'mint' => API_USDC, 'amount' => '427'],
    ], tx_flows($raw));
});

test('trail lists who a wallet deals with and is cached', function (): void {
    api_seed_tokens();
    $sent = i_tx([I_ME, I_OTHER], [], ['preBalances' => [3000005000, 0], 'postBalances' => [1000000000, 2000000000]]);
    $calls = [];
    $rpc = api_rpc_fake(['getSignaturesForAddress' => api_ok([['signature' => 'a', 'blockTime' => 1797999999, 'err' => null]]), 'getTransaction' => api_ok($sent['result'])], $calls);
    assert_same(['type' => 'api_trail', 'id' => I_ME], route_for('/explorer/api/address/' . I_ME . '/trail'));
    $out = api_trail(I_ME, '10.9.9.5', $rpc, fn() => []);
    assert_same(200, $out['status']);
    assert_same([['address' => I_OTHER, 'name' => '', 'sent' => 1, 'received' => 0]], $out['body']['peers']);
    assert_same([1, false], [$out['body']['sampled'], $out['body']['more']]);
    $n = count($calls);
    api_trail(I_ME, '10.9.9.5', $rpc, fn() => []);
    assert_same($n, count($calls), 'second visit is served from cache');
    assert_same(400, api_trail('nope', '10.9.9.5')['status']);
    assert_same(502, api_trail(I_OTHER, '10.9.9.5', api_rpc_fake(['getSignaturesForAddress' => api_fail('offline')]))['status']);
});

test('block ticker skips missing slots', function (): void {
    $rpc = function (string $method, array $params): array {
        if ($method === 'getSlot') {
            return ['result' => 100, 'error' => null];
        }
        return $params[0] === 99 ? ['result' => null, 'error' => 'rpc:Slot 99 was skipped'] : ['result' => ['signatures' => ['a', 'b'], 'blockTime' => 5], 'error' => null];
    };
    $body = api_blocks($rpc)['body'];
    assert_same([100, 98, 97], array_column($body['blocks'], 'slot'));
    assert_same(2, $body['blocks'][0]['tx_count']);
    assert_same(502, api_blocks(api_rpc_fake(['getSlot' => api_fail('offline')]))['status']);
});

test('a beginner explanation is asked for and cached separately', function (): void {
    $prompts = [];
    $send = function (string $prompt) use (&$prompts) { $prompts[] = $prompt; return ['text' => 'n' . count($prompts)]; };
    assert_same('n1', explain('tx', 'simple-id', [], $send)['text']);
    assert_same('n2', explain('tx', 'simple-id', [], $send, null, true)['text']);
    assert_same('n2', explain('tx', 'simple-id', [], $send, null, true)['text']);
    assert_contains('new to crypto', $prompts[1]);
    assert_not_contains('new to crypto', $prompts[0]);
});

test('validator locations are kept for the globe', function (): void {
    $parsed = validators_parse((string) json_encode([['vote_identity' => 'v', 'ip_latitude' => '40.85', 'ip_longitude' => '-74.12'], ['vote_identity' => 'w']]));
    assert_same([40.85, -74.12, null], [$parsed['v']['lat'], $parsed['v']['lon'], $parsed['w']['lat']]);
});

test('system accounts that look alike are not reported, real look-alikes are', function (): void {
    $tx = fn(array $keys) => ['a' => ['result' => ['transaction' => ['message' => ['accountKeys' => $keys]], 'meta' => []]]];
    assert_same([], scam_flags($tx(['Sysvar1nstructions1111111111111111111111111', 'SysvarC1ock11111111111111111111111111111111'])));
    $flags = scam_flags($tx(['9NuiHh5wgRPx69BFGP1ZR8kHiBENGoJrXs5GpZzKAyn8', '9NuAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAyn8']));
    assert_same('Look-alike addresses', $flags[0]['title']);
});
