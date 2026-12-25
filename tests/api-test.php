<?php
declare(strict_types=1);

const API_USDC = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';

function api_test_ip(): string
{
    return 'ip-' . bin2hex(random_bytes(4));
}

function api_rpc_fake(array $map, array &$calls = []): callable
{
    return function (string $method, array $params, int $ttl) use ($map, &$calls): array {
        $calls[] = [$method, $params, $ttl];
        return $map[$method] ?? ['result' => null, 'error' => 'not-found'];
    };
}

function api_ok(mixed $result): array
{
    return ['result' => $result, 'error' => null];
}

function api_fail(string $error): array
{
    return ['result' => null, 'error' => $error];
}

function api_seed_tokens(): void
{
    file_put_contents(meta_index_file(), json_encode([
        API_USDC => ['symbol' => 'USDC', 'name' => 'USD Coin', 'icon' => 'https://static.datapi.jup.ag/u.webp'],
    ]));
    meta_reset_cache();
}

/** explain() caches per id, and later test files reuse SIG. */
function api_forget_sentences(): void
{
    foreach (glob(rpc_cache_dir() . '/explain-*.json') ?: [] as $file) {
        unlink($file);
    }
}

function api_fake_writer(string $text): callable
{
    return fn(string $prompt, array $config): array => ['text' => $text, 'cached' => false, 'error' => null];
}

function api_drain(string $bucket, string $ip): void
{
    for ($i = 0; $i < LIMITS[$bucket]['burst']; $i++) {
        limits_take($bucket, $ip);
    }
}

test('token view marks known tokens and hides unknown logos', function (): void {
    api_seed_tokens();
    assert_same(
        ['known' => true, 'mint' => API_USDC, 'symbol' => 'USDC', 'name' => 'USD Coin', 'logo' => '/explorer/logo/token/' . API_USDC],
        token_view(API_USDC)
    );
    assert_same(['known' => false, 'mint' => 'mint1', 'symbol' => '', 'name' => '', 'logo' => null], token_view('mint1'));
});

test('tx api returns facts, token logos and the sentence', function (): void {
    api_seed_tokens();
    api_forget_sentences();
    $calls = [];
    $rpc = api_rpc_fake(['getTransaction' => api_ok(fixture('tx-swap.json')['result'])], $calls);
    $out = api_tx(SIG, api_test_ip(), $rpc, api_fake_writer('A swap.'));
    assert_same(200, $out['status']);
    assert_same(true, $out['body']['ok']);
    assert_same(SIG, $out['body']['id']);
    assert_same(['text' => 'A swap.', 'error' => null, 'cached' => false], $out['body']['sentence']);
    assert_not_empty($out['body']['token_moves']);
    foreach ($out['body']['token_moves'] as $move) {
        assert_true(array_key_exists('logo', $move['token']));
    }
    foreach ($out['body']['instructions'] as $instruction) {
        assert_true(array_key_exists('logo', $instruction));
    }
    assert_contains('/explorer/assets/logos/programs/', implode(' ', array_column($out['body']['instructions'], 'logo')));
    assert_same(TTL_TX, $calls[0][2]);
    api_forget_sentences();
});

test('tx api asks for and decodes version 1 transactions', function (): void {
    api_forget_sentences();
    $raw = fixture('tx-v1.json')['result'];
    assert_same(1, $raw['version']);
    $calls = [];
    $rpc = api_rpc_fake(['getTransaction' => api_ok($raw)], $calls);
    $out = api_tx(SIG, api_test_ip(), $rpc, api_fake_writer('A call.'));
    assert_same(200, $out['status']);
    assert_same('0.000007224', $out['body']['fee']);
    assert_same(484930059, $out['body']['slot']);
    assert_same(['DcxpYQNtMj8CkeksMkUejFw36atWWAXf3nzJRhJpCoXs'], $out['body']['signers']);
    assert_same('9KGuApSJZmxHaFzk7pYM6W3feZvowVT1q6thnEGsTfzv', $out['body']['instructions'][0]['program_id']);

    api_explain(['kind' => 'tx', 'id' => SIG], api_test_ip(), $rpc, api_fake_writer('A call.'));
    $txCalls = array_values(array_filter($calls, fn($c) => $c[0] === 'getTransaction'));
    assert_same(2, count($txCalls));
    foreach ($txCalls as $call) {
        assert_same([SIG, ['maxSupportedTransactionVersion' => 1, 'encoding' => 'jsonParsed']], $call[1]);
    }
    api_forget_sentences();
});

test('the sentence is quick inline and patient on retry', function (): void {
    api_forget_sentences();
    $rpc = api_rpc_fake([
        'getTransaction' => api_ok(fixture('tx-swap.json')['result']),
        'getBlock' => api_ok(fixture('block.json')['result']),
    ]);
    $timeouts = [];
    $slow = function (string $prompt, array $config) use (&$timeouts): array {
        $timeouts[] = $config['timeout'] ?? null;
        return ['error' => 'llm-error'];
    };
    $tx = api_tx(SIG, api_test_ip(), $rpc, $slow);
    assert_same(200, $tx['status']);
    assert_same('llm-error', $tx['body']['sentence']['error']);
    api_block('481609000', api_test_ip(), $rpc, $slow);
    api_explain(['kind' => 'tx', 'id' => SIG], api_test_ip(), $rpc, $slow);
    api_explain(['kind' => 'block', 'id' => '481609000'], api_test_ip(), $rpc, $slow);
    assert_same([10, 10, 45, 45], $timeouts);
});

test('tx api sentence failure keeps the facts', function (): void {
    api_seed_tokens();
    api_forget_sentences();
    $ip = api_test_ip();
    api_drain('explain', $ip);
    $rpc = api_rpc_fake(['getTransaction' => api_ok(fixture('tx-swap.json')['result'])]);
    $out = api_tx(SIG, $ip, $rpc, api_fake_writer('A swap.'));
    assert_same(200, $out['status']);
    assert_same(true, $out['body']['ok']);
    assert_same(['text' => '', 'error' => 'rate-limited', 'cached' => false], $out['body']['sentence']);
    assert_not_empty($out['body']['fee']);
});

test('cached sentences cost no explain budget', function (): void {
    api_seed_tokens();
    api_forget_sentences();
    $tx = api_rpc_fake(['getTransaction' => api_ok(fixture('tx-swap.json')['result'])]);
    $block = api_rpc_fake(['getBlock' => api_ok(fixture('block.json')['result'])]);
    $writer = api_fake_writer('Cached.');
    $ip = api_test_ip();

    // one miss each for tx and block, then repeat views well past the 12 an hour
    for ($i = 0; $i < LIMITS['explain']['burst']; $i++) {
        api_tx(SIG, $ip, $tx, $writer);
        api_block('481609000', $ip, $block, $writer);
    }
    for ($i = 2; $i < LIMITS['explain']['burst']; $i++) {
        assert_true(limits_take('explain', $ip)['allowed'], 'token ' . $i);
    }
    assert_true(!limits_take('explain', $ip)['allowed']);

    $hit = ['text' => 'Cached.', 'error' => null, 'cached' => true];
    assert_same($hit, api_tx(SIG, $ip, $tx, $writer)['body']['sentence']);
    assert_same($hit, api_block('481609000', $ip, $block, $writer)['body']['sentence']);
    assert_same(
        ['status' => 200, 'body' => ['text' => 'Cached.', 'cached' => true, 'error' => null]],
        api_explain(['kind' => 'tx', 'id' => SIG], $ip, $tx, $writer)
    );

    api_forget_sentences();
    $limited = ['text' => '', 'error' => 'rate-limited', 'cached' => false];
    assert_same($limited, api_block('481609000', $ip, $block, $writer)['body']['sentence']);
    assert_same(429, api_explain(['kind' => 'block', 'id' => '481609000'], $ip, $block, $writer)['status']);
});

test('tx api maps not found, offline and rate limit', function (): void {
    $gone = api_tx(SIG, api_test_ip(), api_rpc_fake([]));
    assert_same(['status' => 404, 'body' => ['ok' => false, 'error' => 'not-found']], $gone);
    $down = api_tx(SIG, api_test_ip(), api_rpc_fake(['getTransaction' => api_fail('offline')]));
    assert_same(['status' => 502, 'body' => ['ok' => false, 'error' => 'offline']], $down);
    $refused = api_tx(SIG, api_test_ip(), api_rpc_fake(['getTransaction' => api_fail('forbidden')]));
    assert_same(['status' => 502, 'body' => ['ok' => false, 'error' => 'offline']], $refused);
    $busy = api_tx(SIG, api_test_ip(), api_rpc_fake(['getTransaction' => api_fail('rate-limited')]));
    assert_same(429, $busy['status']);
    $ip = api_test_ip();
    api_drain('lookup', $ip);
    assert_same(['status' => 429, 'body' => ['ok' => false, 'error' => 'rate-limited']], api_tx(SIG, $ip, api_rpc_fake([])));
    assert_same(['status' => 400, 'body' => ['ok' => false, 'error' => 'unknown']], api_tx('nope', api_test_ip(), api_rpc_fake([])));
});

test('address api returns holdings, recent transactions and zero-balance wallets', function (): void {
    api_seed_tokens();
    $map = [
        'getAccountInfo' => api_ok(fixture('account-empty.json')['result']),
        'getTokenAccountsByOwner' => api_ok(['value' => [
            ['account' => ['data' => ['parsed' => ['info' => ['mint' => API_USDC, 'tokenAmount' => ['amount' => '1500000', 'decimals' => 6]]]]]],
        ]]),
        'getSignaturesForAddress' => api_ok([['signature' => 'sig1', 'slot' => 5, 'blockTime' => 1000, 'err' => null, 'memo' => 'hi']]),
    ];
    $calls = [];
    $out = api_address(ADDR, api_test_ip(), api_rpc_fake($map, $calls));
    assert_same(200, $out['status']);
    assert_same('0', $out['body']['sol']);
    assert_same(2, $out['body']['holding_count']);
    assert_same('USDC', $out['body']['holdings'][0]['token']['symbol']);
    assert_same(['signature' => 'sig1', 'slot' => 5, 'time' => 1000, 'err' => false, 'memo' => 'hi'], $out['body']['recent'][0]);
    assert_same([ADDR, ['limit' => 10]], $calls[3][1]);
    assert_same(TTL_RECENT, $calls[3][2]);

    $map['getTokenAccountsByOwner'] = api_ok(['value' => []]);
    $empty = api_address(ADDR, api_test_ip(), api_rpc_fake($map));
    assert_same(200, $empty['status']);
    assert_same('0', $empty['body']['sol']);
    assert_same([], $empty['body']['holdings']);

    unset($map['getSignaturesForAddress']);
    $quiet = api_address(ADDR, api_test_ip(), api_rpc_fake($map));
    assert_same(200, $quiet['status']);
    assert_same([], $quiet['body']['recent']);

    $map['getTokenAccountsByOwner'] = api_fail('rate-limited');
    assert_same(429, api_address(ADDR, api_test_ip(), api_rpc_fake($map))['status']);
    $map['getAccountInfo'] = api_fail('offline');
    assert_same(502, api_address(ADDR, api_test_ip(), api_rpc_fake($map))['status']);
    assert_same(400, api_address('nope', api_test_ip(), api_rpc_fake($map))['status']);
});

test('address api flags token mints', function (): void {
    $ask = fn(mixed $value) => api_address(ADDR, api_test_ip(), api_rpc_fake([
        'getAccountInfo' => api_ok(['value' => $value]),
        'getTokenAccountsByOwner' => api_ok(['value' => []]),
    ]))['body']['is_mint'];
    assert_same(true, $ask(['data' => ['program' => 'spl-token', 'parsed' => ['type' => 'mint', 'info' => []]]]));
    assert_same(false, $ask(['data' => ['program' => 'spl-token', 'parsed' => ['type' => 'account', 'info' => []]]]));
    assert_same(false, $ask(['data' => ['', 'base64'], 'executable' => true]));
    assert_same(false, $ask(null));
});

test('block api distinguishes skipped, future and outage', function (): void {
    api_forget_sentences();
    $rpc = api_rpc_fake(['getBlock' => api_ok(fixture('block.json')['result'])]);
    $out = api_block('481609000', api_test_ip(), $rpc, api_fake_writer('A block.'));
    assert_same(200, $out['status']);
    assert_same(true, $out['body']['ok']);
    assert_same('481609000', $out['body']['id']);
    assert_same(481609000, $out['body']['slot']);
    assert_same(4, $out['body']['tx_count']);
    assert_same('A block.', $out['body']['sentence']['text']);

    $ask = fn(string $error) => api_block('5', api_test_ip(), api_rpc_fake(['getBlock' => api_fail($error)]));
    assert_same(['status' => 200, 'body' => ['ok' => false, 'reason' => 'skipped']], $ask('not-found'));
    assert_same(['status' => 200, 'body' => ['ok' => false, 'reason' => 'skipped']], $ask('rpc:Slot 123 was skipped, or missing due to ledger jump to recent snapshot'));
    assert_same(['status' => 200, 'body' => ['ok' => false, 'reason' => 'skipped']], $ask('rpc:Slot 123 Was Skipped, or missing in long-term storage'));
    assert_same(['status' => 404, 'body' => ['ok' => false, 'error' => 'not-found']], $ask('rpc:Block not available'));
    assert_same(429, $ask('rate-limited')['status']);
    assert_same(502, $ask('offline')['status']);
    assert_same(400, api_block('abc', api_test_ip(), $rpc)['status']);
    assert_same(400, api_block('1234567890123', api_test_ip(), $rpc)['status']);
    api_forget_sentences();
});

test('token api returns price and supply with degradation', function (): void {
    api_seed_tokens();
    $map = [
        'getTokenSupply' => api_ok(['value' => ['amount' => '1000000000', 'decimals' => 6, 'uiAmountString' => '1000']]),
    ];
    $jup = fn(string $mint) => ['usdPrice' => 1.0, 'mcap' => 900, 'fdv' => 950, 'holderCount' => 12, 'stats24h' => ['priceChange' => -0.5]];
    $calls = [];
    $out = api_token(API_USDC, api_test_ip(), api_rpc_fake($map, $calls), $jup);
    assert_same(200, $out['status']);
    assert_same(1.0, $out['body']['price_usd']);
    assert_same(-0.5, $out['body']['price_change_24h']);
    assert_same(12, $out['body']['holders_count']);
    assert_same('1000', $out['body']['supply']);
    assert_same(6, $out['body']['decimals']);
    assert_true(!array_key_exists('top_holders', $out['body']));
    assert_same(['getTokenSupply', 'getAccountInfo'], array_column($calls, 0));

    $bare = api_token(API_USDC, api_test_ip(), api_rpc_fake($map), fn(string $mint) => null);
    assert_same(200, $bare['status']);
    foreach (['price_usd', 'price_change_24h', 'mcap', 'fdv', 'holders_count'] as $field) {
        assert_same(null, $bare['body'][$field], $field);
    }

    $ask = fn(string $error) => api_token(API_USDC, api_test_ip(), api_rpc_fake(['getTokenSupply' => api_fail($error)]), $jup)['status'];
    assert_same(404, $ask('rpc:Invalid param'));
    assert_same(502, $ask('offline'));
    assert_same(502, $ask('timeout'));
    assert_same(502, $ask('forbidden'));
    assert_same(429, $ask('rate-limited'));
    assert_same(400, api_token('nope', api_test_ip(), api_rpc_fake([]), $jup)['status']);
});

test('network api computes slot, epoch, health, inflation and fees without getSupply', function (): void {
    $map = [
        'getEpochInfo' => api_ok(['absoluteSlot' => 100, 'epoch' => 5, 'slotIndex' => 40, 'slotsInEpoch' => 100]),
        'getRecentPerformanceSamples' => api_ok([['numTransactions' => 600, 'samplePeriodSecs' => 60, 'numSlots' => 250], ['numTransactions' => 500, 'samplePeriodSecs' => 60, 'numSlots' => 200]]),
        'getSlot' => api_ok(1000),
        'getBlockTime' => api_ok(1798000000),
        'getInflationRate' => api_ok(['total' => 0.035]),
        'getPriorityFeeEstimate' => api_ok(['priorityFeeLevels' => ['low' => 0, 'medium' => 1000, 'high' => 5000]]),
    ];
    $calls = [];
    $sol = fn() => ['usdPrice' => 59.0, 'stats24h' => ['priceChange' => 3.6], 'totalSupply' => 639857818.27];
    $out = api_network(api_rpc_fake($map, $calls), $sol, fn() => [SOL_MINT => ['usdPrice' => 50.0]]);
    assert_same(200, $out['status']);
    assert_same(100, $out['body']['slot']);
    assert_same(5, $out['body']['epoch']);
    assert_same(40.0, $out['body']['epoch_progress']);
    assert_same(9, $out['body']['tps'], 'newest four samples: only two here');
    assert_same(9, $out['body']['tps_avg']);
    assert_same(0.267, $out['body']['slot_time_s'], '120s / 450 slots');
    assert_same(25.0, $out['body']['skipped_pct'], '450 of 600 target slots produced');
    assert_same([33.3, 16.7], $out['body']['slot_history'], 'oldest first');
    assert_same(3.5, $out['body']['inflation_pct']);
    assert_true($out['body']['last_block_age_s'] !== null);
    assert_same(['low' => 5000, 'medium' => 5200, 'high' => 6000], $out['body']['fees']['lamports']);
    assert_same([0.00025, 0.00026, 0.0003], array_values($out['body']['fees']['usd']));
    assert_same('639857818.27', $out['body']['supply']);
    assert_same(59.0, $out['body']['sol_price']);
    assert_same(3.6, $out['body']['sol_change_24h']);
    $methods = array_column($calls, 0);
    assert_true(!in_array('getSupply', $methods, true), 'getSupply is never asked of the node');
    assert_same(['getEpochInfo', 'getRecentPerformanceSamples', 'getSlot', 'getBlockTime', 'getInflationRate', 'getPriorityFeeEstimate'], $methods);

    $map['getRecentPerformanceSamples'] = api_ok([]);
    $map['getInflationRate'] = api_fail('offline');
    $bare = api_network(api_rpc_fake($map), fn() => null);
    assert_same(200, $bare['status']);
    assert_same([null, null, null, null], [$bare['body']['tps'], $bare['body']['supply'], $bare['body']['sol_price'], $bare['body']['sol_change_24h']]);
    assert_same([null, null, null], [$bare['body']['slot_time_s'], $bare['body']['skipped_pct'], $bare['body']['inflation_pct']]);

    $map['getRecentPerformanceSamples'] = api_fail('offline');
    assert_same(502, api_network(api_rpc_fake($map), $sol)['status']);
});

test('leaders api names the validators producing the next slots', function (): void {
    $sw = fn() => ['v1' => ['identity' => 'nodeA', 'name' => 'Figment', 'image' => 'https://x/y.png'], 'v2' => ['identity' => 'nodeB', 'name' => 'Other']];
    $rpc = api_rpc_fake(['getSlot' => api_ok(100), 'getSlotLeaders' => api_ok(['nodeA', 'nodeA', 'nodeB', 'nodeA'])]);
    $out = api_leaders($rpc, $sw);
    assert_same(200, $out['status']);
    assert_same(101, $out['body']['slot']);
    assert_same(3, count($out['body']['leaders']));
    assert_same(['nodeA', 'Figment', 'v1', 2], [$out['body']['leaders'][0]['identity'], $out['body']['leaders'][0]['name'], $out['body']['leaders'][0]['vote'], $out['body']['leaders'][0]['slots']]);
    assert_same('/explorer/logo/validator/v1', $out['body']['leaders'][0]['logo']);
    assert_same(['type' => 'api_leaders', 'id' => ''], route_for('/explorer/api/leaders'));
    assert_same(502, api_leaders(api_rpc_fake(['getSlot' => api_ok(1), 'getSlotLeaders' => api_fail('offline')]), $sw)['status']);
});

test('validators report client families and keep an hourly history', function (): void {
    $v = fn(string $k, int $stake) => ['votePubkey' => $k, 'activatedStake' => $stake, 'commission' => 0];
    $sw = fn() => ['a' => ['client' => 'AgaveBam'], 'b' => ['client' => 'JitoLabs'], 'c' => ['client' => 'HarmonicFiredancer']];
    $rpc = api_rpc_fake(['getVoteAccounts' => api_ok(['current' => [$v('a', 50000000000), $v('b', 30000000000), $v('c', 20000000000)], 'delinquent' => []])]);
    $first = api_validators($rpc, $sw, 1798000000)['body'];
    assert_same(['Agave' => 50.0, 'Jito' => 30.0, 'Firedancer' => 20.0], array_column($first['clients'], 'share_pct', 'name'));
    assert_same(1, count($first['client_history']));
    assert_same(1, count(api_validators($rpc, $sw, 1798000100)['body']['client_history']), 'no new snapshot within the hour');
    assert_same(2, count(api_validators($rpc, $sw, 1798003600)['body']['client_history']), 'one more after an hour');
});

test('tx api adds fee check, paid-by and each signer net change in USD', function (): void {
    $me = 'J7eW5qpETtJ7S8JSQ5zgz4ntyXpoP4hpoXtvy3oyjJfb';
    $you = 'HKKp49qGWXd639QsuH7JiLijfVW5UtCVY4s1n2HANwEA';
    api_seed_tokens();
    api_forget_sentences();
    $raw = ['result' => [
        'blockTime' => 1700000000, 'slot' => 1,
        'meta' => ['err' => null, 'fee' => 15000, 'preBalances' => [1000000000, 0], 'postBalances' => [499985000, 500000000], 'preTokenBalances' => [], 'postTokenBalances' => []],
        'transaction' => ['message' => [
            'accountKeys' => [['pubkey' => $me, 'signer' => true], ['pubkey' => $you, 'signer' => false]],
            'header' => ['numRequiredSignatures' => 1], 'instructions' => [],
        ]],
    ]];
    $rpc = api_rpc_fake(['getTransaction' => api_ok($raw['result']), 'getPriorityFeeEstimate' => api_ok(['priorityFeeLevels' => ['low' => 0, 'medium' => 1000, 'high' => 5000]])]);
    $history = fn(string $url) => ['coins' => ['solana:' . SOL_MINT => ['price' => 50.0]]];
    $prices = fn(string $url) => [SOL_MINT => ['usdPrice' => 50.0]];
    $out = api_tx(SIG, api_test_ip(), $rpc, api_fake_writer('Sent 0.5 SOL.'), $prices, null, $history);
    assert_same(200, $out['status']);
    $body = $out['body'];
    assert_same($me, $body['fee_payer']);
    assert_same(15000, $body['fee_check']['lamports']);
    assert_same(5000, $body['fee_check']['base_lamports']);
    assert_same(10000, $body['fee_check']['priority_lamports']);
    assert_same(66.7, $body['fee_check']['priority_pct']);
    assert_same(0.0005, $body['fee_check']['priority_usd']);
    assert_same(['low' => 5000, 'medium' => 5200, 'high' => 6000], $body['fee_check']['typical']['lamports']);
    assert_same([['address' => $me, 'sol_delta' => '-0.500015', 'usd' => -25.0]], $body['net_changes']);
    api_forget_sentences();
});

test('validators api sorts by stake and marks delinquent', function (): void {
    $rpc = api_rpc_fake(['getVoteAccounts' => api_ok([
        'current' => [
            ['votePubkey' => 'v1', 'commission' => 5, 'activatedStake' => 2000000000],
            ['votePubkey' => 'v2', 'commission' => 0, 'activatedStake' => 3000000000],
        ],
        'delinquent' => [['votePubkey' => 'v3', 'commission' => 10, 'activatedStake' => 1000000000]],
    ])]);
    $out = api_validators($rpc, fn() => []);
    assert_same(200, $out['status']);
    assert_same(['v2', 'v1', 'v3'], array_column($out['body']['validators'], 'vote'));
    $v0 = $out['body']['validators'][0];
    assert_same(['v2', '3', 50.0, 0, false, ''], [$v0['vote'], $v0['stake_sol'], $v0['share_pct'], $v0['commission'], $v0['delinquent'], $v0['name']]);
    assert_same(true, $out['body']['validators'][2]['delinquent']);
    assert_true(abs(array_sum(array_column($out['body']['validators'], 'share_pct')) - 100) < 0.05);
    assert_same('6', $out['body']['total_stake']);
    assert_same(3, $out['body']['total']);
    assert_same(502, api_validators(api_rpc_fake(['getVoteAccounts' => api_fail('offline')]), fn() => [])['status']);

    $many = [];
    for ($i = 0; $i < 101; $i++) {
        $many[] = ['votePubkey' => 'v' . $i, 'commission' => 1, 'activatedStake' => 1000];
    }
    $big = api_validators(api_rpc_fake(['getVoteAccounts' => api_ok(['current' => $many, 'delinquent' => []])]), fn() => []);
    assert_same(101, count($big['body']['validators']));
    assert_same(101, $big['body']['total']);
});

test('explain api validates input and enforces the explain budget', function (): void {
    api_forget_sentences();
    $rpc = api_rpc_fake(['getTransaction' => api_ok(fixture('tx-swap.json')['result'])]);
    $writer = api_fake_writer('A swap.');
    $bad = ['status' => 400, 'body' => ['ok' => false, 'error' => 'bad-request']];
    assert_same($bad, api_explain(['kind' => 'address', 'id' => ADDR], api_test_ip(), $rpc, $writer));
    assert_same($bad, api_explain(['kind' => 'block', 'id' => SIG], api_test_ip(), $rpc, $writer));
    assert_same($bad, api_explain(['kind' => 'tx', 'id' => ['x']], api_test_ip(), $rpc, $writer));
    assert_same(404, api_explain(['kind' => 'tx', 'id' => SIG], api_test_ip(), api_rpc_fake([]), $writer)['status']);
    assert_same(
        ['status' => 200, 'body' => ['text' => 'A swap.', 'cached' => false, 'error' => null]],
        api_explain(['kind' => 'tx', 'id' => SIG], api_test_ip(), $rpc, $writer)
    );
    $ip = api_test_ip();
    api_drain('explain', $ip);
    api_forget_sentences();
    assert_same(
        ['status' => 429, 'body' => ['ok' => false, 'error' => 'rate-limited']],
        api_explain(['kind' => 'tx', 'id' => SIG], $ip, $rpc, $writer)
    );
    api_forget_sentences();
    @unlink(meta_index_file());
    meta_reset_cache();
});
