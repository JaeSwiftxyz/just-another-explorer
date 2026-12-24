<?php
declare(strict_types=1);

const P_USDC_BYTES = 'c6fa7af3bedbad3a3d65f36aabc97431b1bbe4c2d2f6e0e47ca60203452f5d61';

test('perps instructions in the logs are recognised for 1000x and Jupiter Perps', function (): void {
    $p = tx_perps(['Program ' . PERPS_1000X . ' invoke [1]', 'Program log: Instruction: UpdatePrice', 'Program ' . PERPS_1000X . ' invoke [1]', 'Program log: Instruction: ClosePosition']);
    assert_same(['venue' => '1000x (formerly YOLO)', 'key' => '1000x', 'action' => 'closed', 'instruction' => 'ClosePosition'], $p);
    assert_same('opened', tx_perps(['Program ' . PERPS_1000X . ' invoke [1]', 'Program log: Instruction: OpenPositionWithSwap'])['action']);
    assert_same('liquidated', tx_perps(['Program ' . PERPS_1000X . ' invoke [1]', 'Program log: Instruction: LiquidatePosition'])['action']);
    assert_same(['key' => 'Jupiter Perps', 'action' => 'closed'], array_intersect_key(tx_perps(['Program ' . PERPS_JUP . ' invoke [1]', 'Program log: Instruction: ClosePositionRequest']), ['key' => 1, 'action' => 1]));
    assert_same(null, tx_perps(['Program ' . PERPS_1000X . ' invoke [1]', 'Program log: Instruction: UpdatePrice']));
    $checks = tx_checks(['success' => true, 'fee' => '0.00001', 'sol_moves' => [], 'token_moves' => [], 'signers' => [I_ME], 'signatures_required' => 1, 'instructions' => [], 'warnings' => [], 'perps' => $p], [], [], []);
    assert_same(['info', 'Closed a perps trade'], [$checks[2]['level'], $checks[2]['title']]);
    assert_contains('1000x (formerly YOLO)', $checks[2]['detail']);
});

test('open positions: 1000x from chain and Jupiter Perps from its API', function (): void {
    api_seed_tokens();
    $raw = str_repeat("\0", 120);
    $raw = substr_replace($raw, "\xaa\xbc\x8f\xe4\x7a\x40\xf7\xd0", 0, 8);
    $raw = substr_replace($raw, "\x01", 80, 1); // long
    $raw = substr_replace($raw, pack('P', 5000000), 81, 8); // $5 margin
    $raw = substr_replace($raw, pack('P', 2500000000), 89, 8); // $2500 notional
    $raw = substr_replace($raw, pack('P', 61364959930000), 97, 8); // entry $61.36
    $raw = substr_replace($raw, pack('P', 1798151442), 105, 8);
    $raw = substr_replace($raw, "\x01", 114, 1); // open
    $marketRaw = str_repeat("\0", 120);
    $marketRaw = substr_replace($marketRaw, hex2bin(P_USDC_BYTES), 8, 32);
    $rpc = function (string $method, array $params) use ($raw, $marketRaw): array {
        if ($method === 'getProgramAccounts') return ['result' => [['pubkey' => 'pos1', 'account' => ['data' => [base64_encode($raw)]]]], 'error' => null];
        if ($method === 'getMultipleAccounts') return ['result' => ['value' => [['data' => [base64_encode($marketRaw)]]]], 'error' => null];
        return ['result' => null, 'error' => 'x'];
    };
    $api = fn(string $url) => ['dataList' => [['asset' => 'SOL', 'side' => 'Long', 'leverage' => '10.0', 'sizeUsd' => '1000000000', 'collateralUsd' => '100000000', 'entryPriceUsd' => '150000000', 'pnlAfterFeesUsd' => '2500000', 'updatedTime' => 1798150000, 'positionPubkey' => 'jup1']]];
    $out = api_positions(I_OTHER, '10.9.9.30', $rpc, $api, 1798000000);
    assert_same(200, $out['status']);
    $pos = $out['body']['positions'];
    assert_same(2, count($pos));
    assert_same(['1000x', 'USDC', 'long', 500.0, 2500.0, 5.0, 61.36496, 1798151442], [$pos[0]['venue'], $pos[0]['market'], $pos[0]['side'], $pos[0]['leverage'], $pos[0]['notional_usd'], $pos[0]['collateral_usd'], $pos[0]['entry_price'], $pos[0]['time']]);
    assert_same(['Jupiter Perps', 'SOL', 'long', 10.0, 1000.0, 100.0, 2.5], [$pos[1]['venue'], $pos[1]['market'], $pos[1]['side'], $pos[1]['leverage'], $pos[1]['notional_usd'], $pos[1]['collateral_usd'], $pos[1]['pnl_usd']]);
    assert_same(['type' => 'api_positions', 'id' => I_OTHER], route_for('/explorer/api/address/' . I_OTHER . '/positions'));
    assert_same(400, api_positions('nope', '10.9.9.31')['status']);
});
