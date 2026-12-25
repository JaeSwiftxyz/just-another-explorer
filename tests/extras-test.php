<?php
declare(strict_types=1);

const EX_ME = 'J7eW5qpETtJ7S8JSQ5zgz4ntyXpoP4hpoXtvy3oyjJfb';
const EX_YOU = 'HKKp49qGWXd639QsuH7JiLijfVW5UtCVY4s1n2HANwEA';
const EX_USDC = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';

function ex_tx(array $keys, array $pre, array $post, array $preT = [], array $postT = [], mixed $err = null, string $program = ''): array
{
    return ['result' => ['meta' => ['err' => $err, 'fee' => 5000, 'preBalances' => $pre, 'postBalances' => $post, 'preTokenBalances' => $preT, 'postTokenBalances' => $postT],
        'transaction' => ['message' => ['accountKeys' => $keys, 'instructions' => $program === '' ? [] : [['programId' => $program]]]]]];
}

function ex_bal(string $owner, string $amount, string $mint = EX_USDC): array
{
    return ['owner' => $owner, 'mint' => $mint, 'uiTokenAmount' => ['amount' => $amount, 'decimals' => 6]];
}

test('history summaries read swaps, sends, receipts and failures', function (): void {
    $sym = fn(string $mint) => $mint === EX_USDC ? 'USDC' : 'tokens';
    $swap = ex_tx([EX_ME], [3000000000], [999995000], [ex_bal(EX_ME, '0')], [ex_bal(EX_ME, '324100000')]);
    assert_same('Swapped 2 SOL for 324.1 USDC', history_summary($swap, EX_ME, [], $sym));
    $send = ex_tx([EX_ME, EX_YOU], [1000000000, 0], [499995000, 500000000]);
    assert_same('Sent 0.5 SOL to Kraken 1', history_summary($send, EX_ME, [EX_YOU => 'Kraken 1'], $sym));
    assert_same('Received 0.5 SOL from J7eW5qp…yjJfb', history_summary($send, EX_YOU, [], $sym));
    $token = ex_tx([EX_ME], [1000000000], [999995000], [ex_bal(EX_ME, '2000000'), ex_bal(EX_YOU, '0')], [ex_bal(EX_ME, '0'), ex_bal(EX_YOU, '2000000')]);
    assert_same('Sent 2 USDC to HKKp49q…ANwEA', history_summary($token, EX_ME, [], $sym));
    $quiet = ex_tx([EX_ME], [1000000000], [999995000], [], [], null, 'JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4');
    assert_same('Used Jupiter v6', history_summary($quiet, EX_ME, [], $sym));
    $dust = ex_tx([EX_YOU, EX_ME], [100000, 1000], [94999, 1001]);
    assert_same('Received 0.000000001 SOL from HKKp49q…ANwEA', history_summary($dust, EX_ME, [], $sym));
    assert_same('Failed transaction', history_summary(ex_tx([EX_ME], [1], [1], [], [], ['InstructionError']), EX_ME, [], $sym));
});

test('token safety flags authorities and dangerous extensions and never guesses', function (): void {
    $clean = token_safety(['mintAuthority' => null, 'freezeAuthority' => null], true, null);
    assert_same(['ok', 'ok', 'ok'], array_column($clean['checks'], 'level'));
    $risky = token_safety(['mintAuthority' => EX_ME, 'freezeAuthority' => EX_ME, 'extensions' => [
        ['extension' => 'permanentDelegate', 'state' => ['delegate' => EX_ME]],
        ['extension' => 'transferFeeConfig', 'state' => ['newerTransferFee' => ['transferFeeBasisPoints' => 500]]],
    ]], false, ['audit' => ['topHoldersPercentage' => 72.4], 'firstPool' => ['createdAt' => '2026-12-01T00:00:00Z']]);
    $text = implode('|', array_column($risky['checks'], 'label'));
    foreach (['More can be minted', 'can be frozen', 'move or burn', '5% fee', 'Not on the verified list'] as $needle) {
        assert_contains($needle, $text);
    }
    assert_same(72.4, $risky['top_holders_pct']);
    assert_same('2026-12-01T00:00:00Z', $risky['first_pool_at']);
    assert_same(null, token_safety(null, true, null), 'no on-chain data must not read as safe');
});

test('labels come from programs, tokens and validators, with names cleaned', function (): void {
    api_seed_tokens();
    $labels = api_labels(
        [EX_USDC, EX_ME, EX_YOU, 'Vote111111111111111111111111111111111111111'],
        fn() => ['somevote' => ['name' => "Kraken\n1 " . str_repeat('x', 80), 'identity' => EX_ME]]
    );
    assert_same('USDC', $labels[EX_USDC]);
    assert_same(40, strlen($labels[EX_ME]));
    assert_contains('Kraken 1 ', $labels[EX_ME]);
    assert_same('Vote', $labels['Vote111111111111111111111111111111111111111']);
    assert_true(!isset($labels[EX_YOU]));
});

test('history api summarises recent transactions and stops when the node pushes back', function (): void {
    $calls = 0;
    $rpc = function (string $method) use (&$calls) {
        if ($method === 'getSignaturesForAddress') {
            return api_ok([['signature' => 's1'], ['signature' => 's2'], ['signature' => 's3']]);
        }
        $calls++;
        return $calls === 1 ? api_ok(ex_tx([EX_ME, EX_YOU], [1000000000, 0], [499995000, 500000000])['result']) : api_fail('rate-limited');
    };
    $out = api_history(EX_ME, api_test_ip(), $rpc, fn() => []);
    assert_same(200, $out['status']);
    assert_same(['s1' => 'Sent 0.5 SOL to HKKp49q…ANwEA'], (array) $out['body']['summaries']);
    assert_same(2, $calls);
    assert_same(400, api_history('nope', api_test_ip(), $rpc)['status']);
});

test('wallet total counts verified tokens only and sorts by value', function (): void {
    api_seed_tokens();
    $holding = fn(string $mint, string $amount) => ['account' => ['data' => ['parsed' => ['info' => ['mint' => $mint, 'tokenAmount' => ['amount' => $amount, 'decimals' => 0]]]]]];
    $rpc = api_rpc_fake([
        'getAccountInfo' => api_ok(['value' => ['lamports' => 2000000000]]),
        'getTokenAccountsByOwner' => api_ok(['value' => [$holding('spam', '1000000'), $holding(EX_USDC, '10')]]),
    ]);
    $prices = fn(string $url) => [SOL_MINT => ['usdPrice' => 50], EX_USDC => ['usdPrice' => 1], 'spam' => ['usdPrice' => 9]];
    $body = api_address(EX_ME, api_test_ip(), $rpc, $prices, fn() => [])['body'];
    // the SPL and Token-2022 calls return the same fake list, so USDC appears twice
    assert_same(120.0, $body['total_usd']);
    assert_same(EX_USDC, $body['holdings'][0]['mint']);
    assert_same(2, $body['unpriced']);
});

test('network and validators report history, epoch end and the halt count', function (): void {
    $net = api_network(api_rpc_fake([
        'getEpochInfo' => api_ok(['absoluteSlot' => 100, 'epoch' => 5, 'slotIndex' => 40, 'slotsInEpoch' => 100]),
        'getRecentPerformanceSamples' => api_ok([['numTransactions' => 1200, 'samplePeriodSecs' => 60, 'numSlots' => 150], ['numTransactions' => 600, 'samplePeriodSecs' => 60, 'numSlots' => 150]]),
        'getSupply' => api_ok(['value' => ['total' => 1]]),
    ]), fn() => null)['body'];
    assert_same([10, 20], $net['tps_history']);
    assert_same(24, $net['epoch_ends_in']);
    $v = fn(string $k, int $stake) => ['votePubkey' => $k, 'activatedStake' => $stake, 'commission' => 0];
    $body = api_validators(api_rpc_fake(['getVoteAccounts' => api_ok(['current' => [$v('a', 20), $v('b', 20), $v('c', 20), $v('d', 20), $v('e', 20)], 'delinquent' => []])]), fn() => [])['body'];
    assert_same(2, $body['halt_count']);
});

test('portfolio history walks recent transfers back from today', function (): void {
    api_seed_tokens();
    $holding = ['account' => ['data' => ['parsed' => ['info' => ['mint' => EX_USDC, 'tokenAmount' => ['amount' => '100000000', 'decimals' => 6]]]]]];
    $calls = 0;
    $rpc = function (string $method) use (&$calls, $holding): array {
        if ($method === 'getAccountInfo') return api_ok(['value' => ['lamports' => 2000000000]]);
        if ($method === 'getTokenAccountsByOwner') return api_ok(['value' => $calls++ === 0 ? [$holding] : []]);
        return api_fail('x');
    };
    $enh = fn(string $id) => [
        ['signature' => 's2', 'timestamp' => 1700000100, 'accountData' => [['account' => EX_ME, 'nativeBalanceChange' => -1000000000]], 'tokenTransfers' => []],
        ['signature' => 's1', 'timestamp' => 1700000000, 'accountData' => [], 'tokenTransfers' => []],
    ];
    $prices = fn(string $url) => [SOL_MINT => ['usdPrice' => 50.0], EX_USDC => ['usdPrice' => 1.0]];
    $out = api_portfolio_history(EX_ME, '10.9.9.50', $rpc, $prices, $enh, 1700000200, fn() => ['body' => ['venue_usd' => [], 'errors' => []]]);
    assert_same(200, $out['status']);
    assert_same([['t' => 1700000000, 'usd' => 250.0], ['t' => 1700000100, 'usd' => 250.0], ['t' => 1700000200, 'usd' => 200.0]], $out['body']['points']);
    assert_same(['type' => 'api_portfolio', 'id' => EX_ME], route_for('/explorer/api/address/' . EX_ME . '/portfolio-history'));
    assert_same(400, api_portfolio_history('nope', '10.9.9.51')['status']);
    $none = api_portfolio_history(EX_ME, '10.9.9.52', $rpc, $prices, fn() => [], 1700000200);
    assert_same(['ok' => true, 'points' => [], 'reason' => 'unavailable'], $none['body']);
});

test('history api returns trading form and frequent counterparties', function (): void {
    api_seed_tokens();
    $rpc = api_rpc_fake(['getSignaturesForAddress' => api_ok([['signature' => 's1']])]);
    $enh = fn(string $id) => [[
        'signature' => 's1', 'type' => 'SWAP',
        'tokenTransfers' => [['mint' => EX_USDC, 'fromUserAccount' => EX_ME, 'toUserAccount' => EX_YOU, 'tokenAmount' => 1]],
        'nativeTransfers' => [['fromUserAccount' => EX_YOU, 'toUserAccount' => EX_ME, 'amount' => 100]],
    ]];
    $out = api_history(EX_ME, '10.9.9.53', $rpc, fn() => [], $enh);
    assert_same(200, $out['status']);
    assert_same(['sampled' => 1, 'swaps' => 1, 'tokens_traded' => 1, 'closed_trades' => 0, 'wins' => 0, 'losses' => 0, 'total_usd' => 0.0, 'best_usd' => null, 'worst_usd' => null], $out['body']['trading']);
    assert_same([['address' => EX_YOU, 'name' => '', 'count' => 1]], $out['body']['counterparties']);
});
