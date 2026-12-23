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

test('recap lists who a wallet deals with', function (): void {
    api_seed_tokens();
    $sent = i_tx([ADDR, I_OTHER], [], ['preBalances' => [3000005000, 0], 'postBalances' => [1000000000, 2000000000]]);
    $rpc = api_rpc_fake(['getSignaturesForAddress' => api_ok([['signature' => 'a', 'blockTime' => 1797999999, 'err' => null]]), 'getTransaction' => api_ok($sent['result'])]);
    $body = api_recap(ADDR, '10.9.9.5', $rpc, fn() => [], fn() => [], 1798000000)['body'];
    assert_same([['address' => I_OTHER, 'name' => '', 'sent' => 1, 'received' => 0]], $body['connections']);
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
