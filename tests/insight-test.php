<?php
declare(strict_types=1);

const I_ME = 'J7eW5qpETtJ7S8JSQ5zgz4ntyXpoP4hpoXtvy3oyjJfb';
const I_TWIN = 'J7eWzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzJfb';
const I_OTHER = '8FnX3xoQRhKzQ2oFyq7yLbkNfa9gEkqGSVXVxEBbFzLo';
const I_SYS = '11111111111111111111111111111111';

function i_transfer(string $from, string $to, int $lamports): array
{
    return ['programId' => I_SYS, 'parsed' => ['type' => 'transfer', 'info' => ['source' => $from, 'destination' => $to, 'lamports' => $lamports]]];
}

function i_tx(array $keys, array $instructions, array $meta = []): array
{
    return ['result' => [
        'blockTime' => 1798000000,
        'transaction' => ['message' => ['accountKeys' => array_map(fn($k, $i) => ['pubkey' => $k, 'signer' => $i === 0], $keys, array_keys($keys)), 'instructions' => $instructions]],
        'meta' => $meta + ['err' => null, 'fee' => 5000, 'preBalances' => [], 'postBalances' => []],
    ]];
}

test('failures are explained from the error and logs', function (): void {
    $jup = 'JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4';
    $custom = fn(int $n) => ['InstructionError' => [0, ['Custom' => $n]]];
    assert_same('Price moved too far', why_failed($custom(6001), ["Program $jup failed: custom program error: 0x1771"])['title']);
    $sol = why_failed($custom(1), ['Transfer: insufficient lamports 5000000, need 2039280000', 'Program ' . I_SYS . ' failed: custom program error: 0x1']);
    assert_same('Not enough SOL', $sol['title']);
    assert_contains('had 0.005 SOL and needed 2.03928 SOL', $sol['detail']);
    assert_same('Not enough balance', why_failed($custom(1), ['Program log: Error: insufficient funds'])['title']);
    assert_same('Ran out of compute', why_failed(['InstructionError' => [0, 'ProgramFailedToComplete']], ['Program x consumed: exceeded CUs meter'])['title']);
    assert_same('Not enough SOL for the fee', why_failed('InsufficientFundsForFee', [])['title']);
    assert_contains('“Cooldown still active”', why_failed($custom(6005), ['Program log: AnchorError occurred. Error Code: Cooldown. Error Number: 6005. Error Message: Cooldown still active.'])['detail']);
    assert_contains('error code 9', why_failed($custom(9), [])['detail']);
    assert_same(null, why_failed(null, []));
});

test('scam signs: dust, links in memos and look-alike addresses', function (): void {
    $titles = fn(array $flags) => array_column($flags, 'title');
    $memo = ['programId' => 'MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr', 'parsed' => 'claim at free-sol.xyz now'];
    $dust = i_tx([I_OTHER, I_ME], [i_transfer(I_OTHER, I_ME, 1000), $memo]);
    assert_same(['Tiny transfer (dust)', 'Link in a memo'], $titles(scam_flags([$dust], I_ME)));
    assert_same([], scam_flags([$dust], I_OTHER), 'the sender is not the target');
    $swap = i_tx([I_ME], [['programId' => 'JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4'], i_transfer(I_ME, I_OTHER, 1000)]);
    assert_same([], scam_flags([$swap]), 'a small tip inside a swap is not dust');
    $poison = scam_flags([i_tx([I_ME, I_OTHER], []), i_tx([I_TWIN, I_ME], [])], I_ME);
    assert_same(['Look-alike addresses'], $titles($poison));
    assert_same([I_ME, I_TWIN], $poison[0]['addresses']);
});

test('tx reply carries values then and now, and why it failed', function (): void {
    api_seed_tokens();
    $raw = i_tx([ADDR], [], ['preBalances' => [3000000000], 'postBalances' => [1000000000], 'err' => 'InsufficientFundsForFee']);
    $asked = '';
    $history = function (string $url) use (&$asked) { $asked = $url; return ['coins' => ['solana:' . SOL_MINT => ['price' => 40.0]]]; };
    $body = api_tx(SIG, '10.9.9.1', api_rpc_fake(['getTransaction' => api_ok($raw['result'])]), fn() => ['text' => 'x'],
        fn(string $url) => [SOL_MINT => ['usdPrice' => 50.0]], fn() => [], $history)['body'];
    assert_contains('/historical/1798000000/solana:' . SOL_MINT, $asked);
    assert_same([['symbol' => 'SOL', 'mint' => SOL_MINT, 'direction' => 'out', 'amount' => '2', 'then_usd' => 80.0, 'now_usd' => 100.0]], $body['values']);
    assert_same('Not enough SOL for the fee', $body['why']['title']);
});

test('fee-sized rows are dropped when something bigger moved', function (): void {
    $move = fn(string $amount) => ['amount' => $amount, 'direction' => 'out'];
    $facts = ['sol_moves' => [$move('0.000005'), $move('3')], 'token_moves' => [], 'signers' => [], 'time' => null];
    assert_same(['3'], array_column(tx_values($facts, [SOL_MINT => 50.0]), 'amount'));
    $facts['sol_moves'] = [$move('0.000005')];
    assert_same(1, count(tx_values($facts, [SOL_MINT => 50.0])));
});

test('recap waits out a rate limit', function (): void {
    api_seed_tokens();
    $calls = 0;
    $rpc = function (string $method) use (&$calls): array {
        if ($method === 'getSignaturesForAddress') {
            return ['result' => [['signature' => 'a', 'blockTime' => 1797999999, 'err' => null]], 'error' => null];
        }
        return ++$calls === 1 ? ['result' => null, 'error' => 'rate-limited'] : ['result' => i_tx([ADDR], [])['result'], 'error' => null];
    };
    assert_same(1, api_recap(ADDR, '10.9.9.4', $rpc, fn() => [], fn() => [], 1798000000)['body']['sampled']);
});

test('holders are merged per owner, capped at twenty, and only the top ten are summed', function (): void {
    $report = ['totalHolders' => 99, 'knownAccounts' => ['pool' => ['name' => 'Orca Pool', 'type' => 'AMM']],
        'topHolders' => array_merge([['owner' => 'pool', 'address' => 'a', 'pct' => 30]], array_map(fn($i) => ['owner' => 'w' . $i, 'address' => 'b', 'pct' => 2], range(1, 24)), [['owner' => 'pool', 'address' => 'c', 'pct' => 1]])];
    $body = api_holders(API_USDC, '10.9.9.2', fn() => $report)['body'];
    assert_same([20, 31.0], [count($body['holders']), $body['holders'][0]['pct']]);
    assert_same(['Orca Pool', true], [$body['holders'][0]['label'], $body['holders'][0]['pool']]);
    assert_same([49.0, 18.0, 99], [$body['top10_pct'], $body['top10_wallets_pct'], $body['total_holders']]);
    assert_same(502, api_holders(API_USDC, "10.9.9.2", fn() => null, fn() => api_fail("offline"))['status']);
    assert_same(404, api_holders(API_USDC, "10.9.9.2", fn() => ["topHolders" => null], fn() => api_fail("offline"))['status']);
});

test('recap counts 30 days, fees paid and the biggest move', function (): void {
    api_seed_tokens();
    $now = 1798000000;
    $sigs = [['signature' => 'a', 'blockTime' => $now - 100, 'err' => null], ['signature' => 'b', 'blockTime' => $now - 90000, 'err' => ['x']], ['signature' => 'old', 'blockTime' => $now - 40 * 86400, 'err' => null]];
    $sent = i_tx([ADDR, I_OTHER], [i_transfer(ADDR, I_OTHER, 2000000000)], ['preBalances' => [3000000000, 0], 'postBalances' => [999995000, 2000000000]]);
    $rpc = api_rpc_fake(['getSignaturesForAddress' => api_ok($sigs), 'getTransaction' => api_ok($sent['result'])]);
    $body = api_recap(ADDR, '10.9.9.3', $rpc, fn() => [SOL_MINT => ['usdPrice' => 50.0]], fn() => [], $now)['body'];
    assert_same([2, 1, 2, 2], [$body['tx_count'], $body['failed'], $body['days_active'], $body['sampled']]);
    assert_same(100.0, $body['biggest']['usd']);
    assert_contains('Sent 2 SOL', $body['biggest']['summary']);
    assert_same('0.00001', $body['fees_sol']);
});
