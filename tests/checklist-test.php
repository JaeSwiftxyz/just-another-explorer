<?php
declare(strict_types=1);

function c_checks(array $over = [], array $prices = [SOL_MINT => 50.0]): array
{
    api_seed_tokens();
    $raw = fixture('tx-swap.json')['result'];
    $facts = tx_facts(['result' => $over + $raw]);
    $facts['why'] = why_failed($facts['error'], $over['meta']['logMessages'] ?? $raw['meta']['logMessages'] ?? []);
    $mints = [SOL_MINT];
    foreach ($facts['token_moves'] as &$move) {
        $move['token'] = token_view($move['mint']);
        $mints[] = $move['mint'];
    }
    if (isset($over['warnings'])) {
        $facts['warnings'] = $over['warnings'];
    }
    return tx_checks($facts, tx_names($facts), $prices + array_fill_keys($mints, 1.0), $mints);
}

test('a good swap gets ticks: succeeded, fee, money moved, signed', function (): void {
    $by = array_column(c_checks(), null, 'title');
    assert_same('ok', $by['Transaction succeeded']['level']);
    assert_contains('0.001121177 SOL', $by['Fee paid']['detail']);
    assert_contains('≈ 0.06 USD', $by['Fee paid']['detail']);
    assert_same('ok', $by['Money moved']['level']);
    assert_same('ok', $by['Signed by its wallet']['level']);
    assert_same('ok', $by['SOL left for fees']['level']);
    assert_contains('still holds', $by['SOL left for fees']['detail']);
    assert_same('warn', $by['Unverified token']['level']);
    assert_same('ok', $by['Signed by its wallet']['level']);
});

test('a failed swap is a cross with the reason and the fee', function (): void {
    $meta = fixture('tx-swap.json')['result']['meta'];
    $by = array_column(c_checks(['meta' => ['err' => ['InstructionError' => [0, ['Custom' => 6001]]]] + $meta, 'blockTime' => 1798000000]), null, 'title');
    assert_same('bad', $by["It didn't go through"]['level']);
    // the fixture is not a Jupiter swap, so the reason is whatever the program logged
    assert_contains('The program refused', $by["It didn't go through"]['detail']);
    assert_contains('What to try', $by["It didn't go through"]['detail']);
    assert_contains('Nothing changed except the fee', $by["It didn't go through"]['detail']);
    assert_contains('was charged for trying', $by['Fee paid']['detail']);
    assert_contains('You signed', $by['Fee paid']['detail']);
});

test('extras: unverified token, dust and look-alikes as warnings', function (): void {
    $factsWarn = [['title' => 'Look-alike addresses', 'detail' => 'Two different addresses here start and end the same.']];
    $by = array_column(c_checks(['warnings' => $factsWarn]), null, 'title');
    assert_same('warn', $by['Look-alike addresses']['level']);
    $titles = array_column(c_checks(['warnings' => array_merge($factsWarn, [['title' => 'Unverified token', 'detail' => 'x']])]), 'title');
    assert_same(1, count(array_keys($titles, 'Unverified token')), 'not said twice');
});

test('the short line is written by the writer and cached, with a plain fallback', function (): void {
    foreach (['gist-a', 'gist-b', 'gist-c'] as $id) @unlink(rpc_cache_dir() . '/explain-tx-short-' . sha1($id) . '.json');
    $prompts = [];
    $send = function (string $p) use (&$prompts) { $prompts[] = $p; return ['text' => 'A wallet swapped SOL for USDC.']; };
    assert_same('A wallet swapped SOL for USDC.', llm_gist('tx', 'gist-a', ['log_tail' => []], $send));
    assert_same('A wallet swapped SOL for USDC.', llm_gist('tx', 'gist-a', ['log_tail' => []], $send));
    assert_same(1, count($prompts));
    assert_contains('under 14 words', $prompts[0]);
    assert_contains('never divide them', $prompts[0]);
    assert_contains('never divide or rescale them by decimals', explain_prompt('tx', []));
    assert_same('A wallet swapped SOL for USDC.', gist_fallback(['flows' => [['from' => 'a', 'to' => 'b', 'mint' => SOL_MINT, 'token' => ['symbol' => '']], ['from' => 'b', 'to' => 'a', 'mint' => API_USDC, 'token' => ['symbol' => 'USDC']]], 'success' => true], []));
    assert_same('This transaction failed. Here is why.', gist_fallback(['flows' => [], 'success' => false], []));
});
