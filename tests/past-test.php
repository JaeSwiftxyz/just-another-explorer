<?php
declare(strict_types=1);

function p_tx(string $sig, array $sol, array $pre = [], array $post = [], array $more = []): array
{
    $tokens = fn(array $list) => array_map(fn($t) => ['owner' => $t[0], 'mint' => $t[1], 'uiTokenAmount' => ['amount' => $t[2], 'decimals' => 6]], $list);
    return ['blockTime' => 1000, 'transaction' => ['signatures' => [$sig], 'message' => ['accountKeys' => array_map(fn($k) => ['pubkey' => $k], array_keys($sol)), 'instructions' => [['programId' => 'ComputeBudget111111111111111111111111111111'], ['programId' => STAKE_PROGRAM]]]],
        'meta' => $more + ['err' => null, 'fee' => 5000, 'preBalances' => array_column($sol, 0), 'postBalances' => array_column($sol, 1), 'preTokenBalances' => $tokens($pre), 'postTokenBalances' => $tokens($post)]];
}

test('a history row has exact amounts, the fee and who was on the other side', function (): void {
    api_seed_tokens();
    $swap = past_row(p_tx('s', [I_ME => [5000005000, 3000000000], I_OTHER => [0, 2000000000]], [[I_ME, API_USDC, '1']], [[I_ME, API_USDC, '900719925474099301']]), I_ME);
    assert_same(['swap', '2', '900719925474.0993', '0.000005', ''], [$swap['kind'], $swap['out'][0]['amount'], $swap['in'][0]['amount'], $swap['fee'], $swap['deposits']], 'no digit lost to a float');
    // sending a token while paying the deposit for the other side's account
    $sent = past_row(p_tx('t', [I_ME => [10000000, 7955720], I_OTHER => [0, 2039280]], [[I_ME, API_USDC, '5000000']], [[I_OTHER, API_USDC, '5000000']]), I_ME);
    assert_same(['out', I_OTHER, '-0.00203928', '5'], [$sent['kind'], $sent['with'], $sent['deposits'], $sent['out'][0]['amount']]);
    $failed = past_row(p_tx('f', [I_ME => [5000, 0]], [], [], ['err' => ['InstructionError' => [0, 'x']]]), I_ME);
    assert_same(['failed', [], '0.000005'], [$failed['kind'], $failed['out'], $failed['fee']], 'a failure moves nothing but still costs a fee');
    $used = past_row(p_tx('a', [I_ME => [5000, 0]]), I_ME);
    assert_same(['app', 'Stake'], [$used['kind'], $used['app']]);
});

test('history filters reach the node, spam is counted out loud, and the page can go on', function (): void {
    api_seed_tokens();
    $rows = [
        p_tx('pay', [I_OTHER => [9000005000, 8000000000], I_ME => [0, 1000000000]]),
        p_tx('dust', [I_OTHER => [9000005000, 9000000000]], [[I_OTHER, API_USDC, '100']], [[I_ME, API_USDC, '100']]),
        p_tx('junk', [I_OTHER => [9000005000, 9000000000]], [], [[I_ME, I_OTHER, '100000000000']]),
    ];
    $calls = [];
    $rpc = api_rpc_fake(['getTransactionsForAddress' => api_ok(['data' => $rows, 'paginationToken' => null])], $calls);
    $prices = fn() => [API_USDC => ['usdPrice' => 1.0], SOL_MINT => ['usdPrice' => 60.0]];
    $body = api_past(I_ME, ['show' => 'in', 'from' => '2026-01-01', 'to' => '2026-01-01', 'cursor' => '9:1'], api_test_ip(), $rpc, $prices, 1)['body'];
    assert_same([['pay'], 2, null], [array_column($body['rows'], 'signature'), $body['hidden'], $body['cursor']]);
    assert_same(['tokenAccounts' => 'balanceChanged', 'blockTime' => ['gte' => 1767225600, 'lte' => 1767311999], 'status' => 'succeeded', 'tokenTransfer' => ['direction' => 'in']], $calls[0][1][1]['filters']);
    assert_same('9:1', $calls[0][1][1]['paginationToken']);
    assert_same(3, count(api_past(I_ME, ['spam' => '1'], api_test_ip(), $rpc, $prices, 1)['body']['rows']));
    assert_same(['pay'], array_column(api_past(I_ME, ['spam' => '1', 'token' => 'sol'], api_test_ip(), $rpc, $prices, 1)['body']['rows'], 'signature'));
    foreach (['bad-date' => ['from' => '2026-02-31'], 'token-unknown' => ['token' => 'NOPE'], 'bad-with' => ['with' => 'bob'], 'unknown' => ['cursor' => 'x']] as $error => $query) {
        assert_same([400, $error], [($res = api_past(I_ME, $query, api_test_ip(), $rpc, $prices, 1))['status'], $res['body']['error']]);
    }
});

test('.sns names open a wallet, and an old .sol name says it was looked up as .sns', function (): void {
    $asked = [];
    $http = function (string $path) use (&$asked): array {
        $asked[] = $path;
        return match ($path) {
            'resolve/toly.sns' => [200, I_OTHER],
            'safe-resolve/new.sol' => [200, I_ME],
            'safe-resolve/toly.sol' => [400, 'Unsupported TLD'],
            'resolve/down.sns' => [0, null],
            'resolve/odd.sns' => [200, '<script>'],
            default => [404, 'Domain not found'],
        };
    };
    $name = fn(string $q) => api_name($q, api_test_ip(), $http);
    assert_same(['ok' => true, 'name' => 'toly.sns', 'address' => I_OTHER, 'paused' => false], $name(' Toly.SNS ')['body']);
    assert_same(['toly.sns', true], [$name('toly.sol')['body']['name'], $name('toly.sol')['body']['paused']]);
    assert_same([I_ME, false], [$name('new.sol')['body']['address'], $name('new.sol')['body']['paused']], 'the new registry wins once it answers');
    assert_same([404, 502, 502, 400], [$name('nobody.sns')['status'], $name('down.sns')['status'], $name('odd.sns')['status'], $name('../x.sns')['status']]);
    assert_same('bob.sns', api_wallet_name(I_ME, api_test_ip(), fn() => [200, ['reverse' => 'bob', 'stale' => false]])['body']['name']);
    assert_same('', api_wallet_name(I_ME, api_test_ip(), fn() => [200, ['reverse' => 'bob', 'stale' => true]])['body']['name'], 'a name that was sold is not theirs');
    assert_same('', api_wallet_name(I_ME, api_test_ip(), fn() => [200, null])['body']['name']);
});

test('stake is added up with its state, its validator and what it earned', function (): void {
    $state = fn(string $start, string $stop) => stake_state(['activationEpoch' => $start, 'deactivationEpoch' => $stop], 100);
    assert_same(['active', 'starting', 'stopping', 'idle', 'idle', 'idle'], [$state('50', STAKE_NEVER), $state('100', STAKE_NEVER), $state('50', '100'), $state('50', '99'), $state('100', '100'), stake_state(null, 100)]);
    $account = fn(string $key, int $lamports, ?array $delegation) => ['pubkey' => $key, 'account' => ['lamports' => $lamports, 'data' => ['parsed' => ['info' => ['meta' => ['lockup' => ['unixTimestamp' => 0]]] + ($delegation === null ? [] : ['stake' => ['delegation' => $delegation]])]]]];
    $calls = [];
    $rpc = api_rpc_fake([
        'getProgramAccounts' => api_ok([$account('idle', 1000000000, null), $account('busy', 3000000000, ['voter' => 'V1', 'activationEpoch' => '5', 'deactivationEpoch' => STAKE_NEVER])]),
        'getEpochInfo' => api_ok(['epoch' => 100]), 'getInflationReward' => api_ok([['amount' => 1500000]]), 'getVoteAccounts' => api_ok(['current' => [['votePubkey' => 'V2', 'commission' => 0]]]),
    ], $calls);
    $body = api_stake(I_ME, api_test_ip(), $rpc, fn() => [SOL_MINT => ['usdPrice' => 50.0]], fn() => ['V1' => ['name' => 'Val']], 1)['body'];
    assert_same(['4', 200.0, 2], [$body['sol'], $body['usd'], $body['count']]);
    assert_same([['3', 'active', 'Val', true], ['1', 'idle', '', false]], array_map(fn($a) => [$a['sol'], $a['state'], $a['name'], $a['down']], $body['accounts']), 'a validator that stopped voting is pointed out');
    assert_same([STAKE_EPOCHS, ['epoch' => 99, 'sol' => '0.0015']], [count($body['rewards']), end($body['rewards'])]);
    assert_same([['busy'], ['epoch' => 86]], $calls[2][1], 'idle stake is not asked about');
    $empty = api_stake(I_OTHER, api_test_ip(), api_rpc_fake(['getProgramAccounts' => api_ok([]), 'getEpochInfo' => api_ok(['epoch' => 100])]), fn() => [], fn() => [], 1)['body'];
    assert_same(['0', null, []], [$empty['sol'], $empty['usd'], $empty['rewards']]);
});

test('history, stake and names have addresses', function (): void {
    foreach (['/api/address/' . ADDR . '/past?show=in' => 'api_past', '/api/address/' . ADDR . '/stake' => 'api_stake', '/api/address/' . ADDR . '/name' => 'api_name', '/api/name/toly.sns' => 'api_resolve', '/address/' . ADDR . '/history' => 'address'] as $path => $type) {
        assert_same($type, route_for($path)['type'], $path);
    }
});
