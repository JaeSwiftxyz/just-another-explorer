<?php
declare(strict_types=1);

test('nfts come from the keyed DAS endpoint without fungible tokens or placeholder images', function (): void {
    $items = [
        ['id' => 'n1', 'interface' => 'V1_NFT', 'content' => ['metadata' => ['name' => 'ZMB 0496'], 'links' => ['image' => 'https://arweave.net/x.png']], 'grouping' => [['group_key' => 'collection', 'group_value' => 'coll1']]],
        ['id' => 'n2', 'interface' => 'MplBubblegumV2', 'content' => ['metadata' => ['name' => 'Compressed'], 'links' => ['image' => 'data:image/png,omitted;bytes=1']], 'compression' => ['compressed' => true]],
        ['id' => 'f1', 'interface' => 'FungibleToken', 'content' => ['metadata' => ['name' => 'BONK']]],
        ['id' => 'n3', 'interface' => 'V1_NFT', 'content' => ['metadata' => ['name' => '']]],
    ];
    $out = api_nfts(I_ME, '10.9.9.20', api_rpc_fake(['getAssetsByOwner' => ['result' => ['total' => 12, 'items' => $items], 'error' => null]]), 1798000000);
    assert_same(200, $out['status']);
    assert_same(['n1', 'n2', 'n3'], array_column($out['body']['nfts'], 'id'));
    assert_same(['https://arweave.net/x.png', ''], [$out['body']['nfts'][0]['image'], $out['body']['nfts'][1]['image']]);
    assert_same(['coll1', true, 'Untitled'], [$out['body']['nfts'][0]['collection'], $out['body']['nfts'][1]['compressed'], $out['body']['nfts'][2]['name']]);
    assert_same(12, $out['body']['total']);
    assert_same(['type' => 'api_nfts', 'id' => I_ME], route_for('/explorer/api/address/' . I_ME . '/nfts'));
    assert_same(502, api_nfts(I_ME, '10.9.9.21', api_rpc_fake(['getAssetsByOwner' => api_fail('forbidden')]), 1798000000)['status']);
    assert_same(400, api_nfts('nope', '10.9.9.22')['status']);
});

test('swap fee estimate adds the base fee to the medium priority fee', function (): void {
    $rpc = api_rpc_fake(['getPriorityFeeEstimate' => ['result' => ['priorityFeeLevels' => ['low' => 0.0, 'medium' => 670.0, 'high' => 50000.0]], 'error' => null]]);
    $out = api_swap_fee('10.9.9.23', ['inputMint' => SOL_MINT, 'outputMint' => API_USDC], $rpc, fn() => [SOL_MINT => ['usdPrice' => 50.0]]);
    assert_same(200, $out['status']);
    assert_same(['low' => 5000, 'medium' => 5201, 'high' => 20000], $out['body']['lamports']);
    assert_same(['type' => 'api_swap_fee', 'id' => ''], route_for('/explorer/api/swap/fee'));
    assert_same(0, preg_match('/jup/i', (string) json_encode($out['body'])));
    assert_same(502, api_swap_fee('10.9.9.24', [], api_rpc_fake(['getPriorityFeeEstimate' => api_fail('offline')]))['status']);
});

test('parsed history replaces raw lookups when available and shortens addresses', function (): void {
    api_seed_tokens();
    $rpc = api_rpc_fake(['getSignaturesForAddress' => api_ok([['signature' => 's1', 'blockTime' => 1798000000, 'err' => null]])]);
    $enh = fn(string $addr) => [
        ['signature' => 's1', 'type' => 'TRANSFER', 'description' => 'Alice transferred 2 SOL to ' . I_OTHER . '.'],
        ['signature' => 's2', 'type' => 'SWAP', 'description' => ''],
    ];
    $out = api_history(I_ME, '10.9.9.25', $rpc, fn() => [], $enh);
    assert_same(200, $out['status']);
    assert_contains('Alice transferred 2 SOL to ' . sol_short(I_OTHER) . '.', $out['body']['summaries']->s1);
    assert_same('Swap', $out['body']['summaries']->s2);
    // without the parsed feed the old raw path still works
    $calls = [];
    $raw = i_tx([I_ME, I_OTHER], [i_transfer(I_ME, I_OTHER, 2000000000)], ['preBalances' => [3000000000, 0], 'postBalances' => [999995000, 2000000000]]);
    $rpc2 = api_rpc_fake(['getSignaturesForAddress' => api_ok([['signature' => 'a', 'blockTime' => 1, 'err' => null]]), 'getTransaction' => api_ok($raw['result'])], $calls);
    $old = api_history(I_ME, '10.9.9.26', $rpc2, fn() => []);
    assert_same(2, count($calls));
    assert_contains('Sent 2 SOL to', $old['body']['summaries']->a);
});
