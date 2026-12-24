<?php
declare(strict_types=1);

function s_raw(array $over = []): array
{
    $usdc = API_USDC;
    return ['result' => [
        'blockTime' => 1798000000,
        'transaction' => ['message' => [
            'accountKeys' => array_map(fn($k, $i) => ['pubkey' => $k, 'signer' => $i === 0], [I_ME, 'wsolAcct', 'usdcAcct', I_OTHER, 'poolWsol', 'poolUsdc', 'JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4'], range(0, 6)),
            'instructions' => [['programId' => 'ComputeBudget111111111111111111111111111111'], ['programId' => 'JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4']],
        ]],
        'meta' => ['err' => null, 'fee' => 5000, 'preBalances' => [5000000000, 0, 0, 0, 0, 0, 0], 'postBalances' => [1000000000, 0, 0, 0, 0, 0, 0],
            'preTokenBalances' => [
                ['accountIndex' => 1, 'mint' => SOL_MINT, 'owner' => I_ME, 'uiTokenAmount' => ['amount' => '5000000000', 'decimals' => 9]],
                ['accountIndex' => 2, 'mint' => $usdc, 'owner' => I_ME, 'uiTokenAmount' => ['amount' => '0', 'decimals' => 6]],
                ['accountIndex' => 4, 'mint' => SOL_MINT, 'owner' => I_OTHER, 'uiTokenAmount' => ['amount' => '0', 'decimals' => 9]],
                ['accountIndex' => 5, 'mint' => $usdc, 'owner' => I_OTHER, 'uiTokenAmount' => ['amount' => '427034432', 'decimals' => 6]],
            ],
            'postTokenBalances' => [
                ['accountIndex' => 1, 'mint' => SOL_MINT, 'owner' => I_ME, 'uiTokenAmount' => ['amount' => '0', 'decimals' => 9]],
                ['accountIndex' => 2, 'mint' => $usdc, 'owner' => I_ME, 'uiTokenAmount' => ['amount' => '427034432', 'decimals' => 6]],
                ['accountIndex' => 4, 'mint' => SOL_MINT, 'owner' => I_OTHER, 'uiTokenAmount' => ['amount' => '4092600000', 'decimals' => 9]],
                ['accountIndex' => 5, 'mint' => $usdc, 'owner' => I_OTHER, 'uiTokenAmount' => ['amount' => '0', 'decimals' => 6]],
            ],
            'innerInstructions' => [['index' => 1, 'instructions' => [
                ['programId' => 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA', 'parsed' => ['type' => 'transfer', 'info' => ['amount' => '4092600000', 'authority' => I_ME, 'destination' => 'poolWsol', 'source' => 'wsolAcct']]],
                ['programId' => 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA', 'parsed' => ['type' => 'transfer', 'info' => ['amount' => '427034432', 'authority' => I_OTHER, 'destination' => 'usdcAcct', 'source' => 'poolUsdc']]],
            ]]],
        ],
    ] + $over];
}

test('story steps follow the real transfers and keep only the signer\'s', function (): void {
    api_seed_tokens();
    $steps = tx_story(s_raw());
    assert_same(2, count($steps));
    assert_same(['SOL', '4.0926', 'out', I_OTHER, 'Jupiter v6'], [$steps[0]['symbol'], $steps[0]['amount'], $steps[0]['direction'], $steps[0]['counterparty'], $steps[0]['program']]);
    assert_same(['USDC', '427.034432', 'in', I_OTHER, 'Jupiter v6'], [$steps[1]['symbol'], $steps[1]['amount'], $steps[1]['direction'], $steps[1]['counterparty'], $steps[1]['program']]);
    $failed = s_raw();
    $failed['result']['meta']['err'] = ['x'];
    assert_same([], tx_story($failed), 'a failed transaction has no steps');
});

test('wallet story: age, count and biggest recent receipt', function (): void {
    api_seed_tokens();
    $incoming = i_tx([I_OTHER, I_ME], [i_transfer(I_OTHER, I_ME, 2000000000)], ['preBalances' => [3000000000, 0], 'postBalances' => [999995000, 2000000000]]);
    $entries = [['signature' => 'a', 'blockTime' => 1797999000, 'err' => null], ['signature' => 'b', 'blockTime' => 1797000000, 'err' => ['x']]];
    $rpc = api_rpc_fake(['getSignaturesForAddress' => ['result' => $entries, 'error' => null], 'getTransaction' => ['result' => $incoming['result'], 'error' => null]]);
    $out = api_story(I_ME, '10.9.9.9', $rpc, fn() => [SOL_MINT => ['usdPrice' => 50.0]], fn() => []);
    assert_same(200, $out['status']);
    $b = $out['body'];
    assert_same([true, 2, 1, 1797000000], [$b['complete'], $b['tx_count'], $b['failed'], $b['since']]);
    assert_same(['2', 'SOL', 100.0, 'a'], [$b['biggest']['amount'], $b['biggest']['symbol'], $b['biggest']['usd'], $b['biggest']['signature']]);
    assert_same([1797999000, 2, 1, 50.0], [$b['last'], $b['active_days'], $b['busiest']['count'], $b['failed_pct']]);
    assert_same(['b', 'a', '0', 0, null], [$b['first_signature'], $b['last_signature'], $b['fees_sol'], $b['swaps'], $b['biggest_out']]);
    assert_same(['type' => 'api_story', 'id' => I_ME], route_for('/explorer/api/address/' . I_ME . '/story'));
    assert_same(400, api_story('nope', '10.9.9.9')['status']);
});
