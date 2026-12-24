<?php
declare(strict_types=1);

function swap_fake_quote(): array
{
    return ['inputMint' => SOL_MINT, 'outputMint' => API_USDC, 'inAmount' => '1000000000', 'outAmount' => '60238000', 'otherAmountThreshold' => '59635620', 'slippageBps' => 100, 'priceImpactPct' => '0.00005',
        'routePlan' => [['swapInfo' => ['label' => 'Manifest'], 'percent' => 70], ['swapInfo' => ['label' => 'Jupiter RFQ'], 'percent' => 30]]];
}

test('swap quote validates input and never names the provider', function (): void {
    $seen = '';
    $get = function (string $url, int $ttl) use (&$seen) { $seen = $url; return swap_fake_quote(); };
    $out = api_swap_quote(['inputMint' => SOL_MINT, 'outputMint' => API_USDC, 'amount' => '1000000000', 'slippageBps' => '100'], 'ip-sw1', $get);
    assert_same(200, $out['status']);
    assert_contains('inputMint=' . SOL_MINT, $seen);
    assert_contains('slippageBps=100', $seen);
    $b = $out['body'];
    assert_same(['60238000', '59635620', 100], [$b['outAmount'], $b['minOut'], $b['slippageBps']]);
    assert_same([['label' => 'Manifest', 'percent' => 70.0], ['label' => 'Aggregator', 'percent' => 30.0]], $b['routes']);
    assert_same(1, preg_match('/^[a-f0-9]{32}$/', $b['quoteId']));
    assert_same(0, preg_match('/jup/i', (string) json_encode($b)), 'provider name must not reach the browser');
    assert_same(['type' => 'api_swap_quote', 'id' => ''], route_for('/explorer/api/swap/quote'));
    assert_same(['type' => 'api_swap', 'id' => ''], route_for('/explorer/api/swap'));
});

test('swap quote rejects bad amounts, same tokens and bad slippage', function (): void {
    $get = fn() => swap_fake_quote();
    $bad = [
        ['inputMint' => SOL_MINT, 'outputMint' => SOL_MINT, 'amount' => '1'],
        ['inputMint' => SOL_MINT, 'outputMint' => API_USDC, 'amount' => '1.5'],
        ['inputMint' => SOL_MINT, 'outputMint' => API_USDC, 'amount' => '0'],
        ['inputMint' => SOL_MINT, 'outputMint' => API_USDC, 'amount' => '10', 'slippageBps' => '9999'],
        ['inputMint' => 'nope', 'outputMint' => API_USDC, 'amount' => '10'],
    ];
    foreach ($bad as $i => $q) {
        assert_same(400, api_swap_quote($q, 'ip-swb' . $i, $get)['status'], json_encode($q));
    }
    assert_same(502, api_swap_quote(['inputMint' => SOL_MINT, 'outputMint' => API_USDC, 'amount' => '10'], 'ip-sw-fail', fn() => null)['status']);
});

test('swap builds a transaction from a saved quote', function (): void {
    $quote = api_swap_quote(['inputMint' => SOL_MINT, 'outputMint' => API_USDC, 'amount' => '1000000000', 'slippageBps' => '100'], 'ip-sw7', fn() => swap_fake_quote())['body'];
    $got = null;
    $post = function (string $url, array $payload) use (&$got) { $got = [$url, $payload]; return ['swapTransaction' => 'BASE64TX', 'lastValidBlockHeight' => 123]; };
    $out = api_swap(['quoteId' => $quote['quoteId'], 'userPublicKey' => API_USDC], 'ip-sw8', $post);
    assert_same(200, $out['status']);
    assert_same(['ok' => true, 'transaction' => 'BASE64TX', 'lastValidBlockHeight' => 123, 'outAmount' => '60238000', 'minOut' => '59635620'], $out['body']);
    assert_same('https://lite-api.jup.ag/swap/v1/swap', $got[0]);
    assert_same(swap_fake_quote(), $got[1]['quoteResponse']);
    assert_same([true, true], [$got[1]['wrapAndUnwrapSol'], $got[1]['dynamicComputeUnitLimit']]);
    assert_same(0, preg_match('/jup/i', (string) json_encode($out['body'])), 'provider name must not reach the browser');
    assert_same(404, api_swap(['quoteId' => str_repeat('a', 32), 'userPublicKey' => API_USDC], 'ip-sw9', $post)['status']);
    assert_same(400, api_swap(['quoteId' => 'nope', 'userPublicKey' => '~bad'], 'ip-sw10', $post)['status']);
    assert_same(502, api_swap(['quoteId' => $quote['quoteId'], 'userPublicKey' => API_USDC], 'ip-sw11', fn() => null)['status']);
});
