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
    $api = fn(string $url) => ['dataList' => [['marketMint' => SOL_MINT, 'side' => 'short', 'leverage' => '19.4', 'sizeUsdDelta' => '4086332909', 'collateralUsd' => '210587946', 'entryPrice' => '61.07', 'pnlAfterFeesUsd' => '-8.99', 'value' => '201.59', 'updatedTime' => 1798153990, 'positionPubkey' => 'jup1']]];
    $gumApi = fn(string $url) => ['subaccounts' => [['pubkey' => 'gumsub', 'accountValueUsd' => '583.06', 'positions' => [['symbol' => 'JUP', 'side' => 'long', 'size' => '21331.3', 'avgEntryPrice' => '0.1943827', 'markPrice' => '0.19793', 'margin' => '325.111813', 'unrealizedPnl' => '75.668179', 'selectedLeverage' => 13]]]]];
    $out = api_positions(I_OTHER, '10.9.9.30', $rpc, $api, $gumApi, 1798000000);
    assert_same(200, $out['status']);
    $pos = $out['body']['positions'];
    assert_same(3, count($pos));
    assert_same(['GUM (Jupiter Beta)', 'JUP', 'long', 4222.1, 325.11, 75.67, 13.0], [$pos[2]['venue'], $pos[2]['market'], $pos[2]['side'], $pos[2]['notional_usd'], $pos[2]['collateral_usd'], $pos[2]['pnl_usd'], $pos[2]['leverage']]);
    assert_same(['1000x', 'USDC', 'long', 500.0, 2500.0, 5.0, 61.36496, 1798151442], [$pos[0]['venue'], $pos[0]['market'], $pos[0]['side'], $pos[0]['leverage'], $pos[0]['notional_usd'], $pos[0]['collateral_usd'], $pos[0]['entry_price'], $pos[0]['time']]);
    assert_same(['Jupiter Perps', 'SOL', 'short', 19.4, 4086.33, 210.59, 61.07, -8.99], [$pos[1]['venue'], $pos[1]['market'], $pos[1]['side'], $pos[1]['leverage'], $pos[1]['notional_usd'], $pos[1]['collateral_usd'], $pos[1]['entry_price'], $pos[1]['pnl_usd']]);
    assert_same(789.65, $out['body']['perps_value_usd'], 'portfolio value in perps = 1000x margin + Jupiter position value + GUM account value');
    assert_same(['type' => 'api_positions', 'id' => I_OTHER], route_for('/explorer/api/address/' . I_OTHER . '/positions'));
    assert_same(400, api_positions('nope', '10.9.9.31')['status']);
});

test('a closed 1000x trade gets its profit from the close payout and the opening cost', function (): void {
    $posRaw = str_repeat("\0", 120);
    $posRaw = substr_replace($posRaw, hex2bin('aabc8fe47a40f7d0'), 0, 8);
    $close = ['transaction' => ['signatures' => ['close1'], 'message' => ['accountKeys' => [I_ME, 'posAcct']]], 'meta' => ['err' => null, 'fee' => 10000,
        'preTokenBalances' => [['accountIndex' => 2, 'mint' => JUPUSD_MINT, 'owner' => I_ME, 'uiTokenAmount' => ['uiAmountString' => '0']]],
        'postTokenBalances' => [['accountIndex' => 2, 'mint' => JUPUSD_MINT, 'owner' => I_ME, 'uiTokenAmount' => ['uiAmountString' => '178.123564']]]]];
    $opened = ['blockTime' => 1798150263, 'transaction' => ['message' => ['accountKeys' => [I_ME]]], 'meta' => ['err' => null, 'fee' => 5000, 'preBalances' => [2000000000], 'postBalances' => [999995000]]];
    $rpc = function (string $method, array $params) use ($posRaw, $opened): array {
        if ($method === 'getMultipleAccounts') return ['result' => ['value' => [null, ['owner' => PERPS_1000X, 'data' => [base64_encode($posRaw)]]]], 'error' => null];
        if ($method === 'getSignaturesForAddress') return ['result' => [['signature' => 'close1'], ['signature' => 'open1']], 'error' => null];
        if ($method === 'getTransaction') return ['result' => $opened, 'error' => null];
        return ['result' => null, 'error' => 'x'];
    };
    $pnl = perps_1000x_pnl($close, $rpc, fn(string $url) => ['coins' => ['solana:' . SOL_MINT => ['price' => 60.0]]]);
    assert_same([118.12, 196.9], [$pnl['usd'], $pnl['pct']]);
    // the loss case: payout smaller than the cost
    $close['meta']['postTokenBalances'][0]['uiTokenAmount']['uiAmountString'] = '20';
    $pnl = perps_1000x_pnl($close, $rpc, fn(string $url) => ['coins' => ['solana:' . SOL_MINT => ['price' => 60.0]]]);
    assert_same([-40.0, -66.7], [$pnl['usd'], $pnl['pct']]);
});

test('a perps venue keeps its last good answer when the API fails or rate limits', function (): void {
    $key = 'fallback-test-' . bin2hex(random_bytes(4));
    $good = ['subaccounts' => [['positions' => [['symbol' => 'JUP']]]]];
    $ok = fn($d) => is_array($d['subaccounts'] ?? null);
    $bad = ['error' => ['code' => 'rate_limited']];
    assert_same($good, perps_venue('gum', $key, fn() => $good, $ok, 1000));
    $calls = 0;
    assert_same($good, perps_venue('gum', $key, function () use (&$calls) { $calls++; return null; }, $ok, 1005), 'within the cache window the API is not called');
    assert_same(0, $calls);
    assert_same($good, perps_venue('gum', $key, function () use (&$calls, $bad) { $calls++; return $bad; }, $ok, 1020), 'a rate-limited venue falls back to the last good answer');
    assert_same(1, $calls);
    assert_same(null, perps_venue('gum', $key . '-new', fn() => $bad, $ok, 1020), 'with no saved answer it reports nothing');
});
