<?php
declare(strict_types=1);

const M_FAKE = 'Fake1111111111111111111111111111111111111111';

test('scam check spots a copycat token and never calls anything safe', function (): void {
    api_seed_tokens();
    $mint = fn(array $info) => api_rpc_fake(['getAccountInfo' => api_ok(['value' => ['data' => ['parsed' => ['type' => 'mint', 'info' => $info]]]])]);
    $http = fn(string $url) => str_contains($url, 'rugcheck') ? ['risks' => [['name' => 'Low liquidity', 'level' => 'danger', 'description' => 'Thin']], 'topHolders' => [['owner' => I_OTHER, 'pct' => 64.0]]]
        : [['symbol' => 'usdc', 'liquidity' => 40, 'firstPool' => ['createdAt' => '2026-01-01T00:00:00Z']]];
    $body = api_scam(M_FAKE, api_test_ip(), $mint(['mintAuthority' => I_OTHER, 'freezeAuthority' => null]), $http, null, strtotime('2026-01-02T06:00:00Z'))['body'];
    assert_same('danger', $body['verdict']);
    $titles = array_column($body['flags'], 'title');
    foreach (['Copies the name of a verified token', 'Low liquidity', 'More can be minted', 'Very new', 'Hardly any money to sell into', 'One wallet holds 64%', 'Not on the verified list'] as $title) {
        assert_true(in_array($title, $titles, true), $title . ' in ' . implode(', ', $titles));
    }
    assert_same(API_USDC, $body['flags'][array_search('Copies the name of a verified token', $titles, true)]['address']);
    $clean = api_scam(API_USDC, api_test_ip(), $mint(['mintAuthority' => null, 'freezeAuthority' => null]), fn() => null)['body'];
    assert_same('none', $clean['verdict']);
    assert_same(['trading and age', 'RugCheck’s report', 'the biggest holders'], $clean['missed'], 'what could not be read is said out loud');
});

test('scam check flags dusting wallets and flagged wallets', function (): void {
    api_seed_tokens();
    $rows = array_map(fn($i) => l_row('s' . $i, 9, I_ME, perps_b58(str_repeat(chr($i + 1), 32)), 0.00001), range(0, 24));
    $rpc = api_rpc_fake(['getAccountInfo' => api_ok(['value' => ['owner' => SYSTEM_PROGRAM]]), 'getTransactionsForAddress' => api_ok(['data' => [['blockTime' => 1000]]]), 'getTransfersByAddress' => api_ok(['data' => $rows])]);
    $body = api_scam(I_ME, api_test_ip(), $rpc, null, null, 1000 + 7200)['body'];
    assert_same([['bad', 'Sends specks of SOL to strangers'], ['warn', 'Brand new wallet']], array_map(fn($f) => [$f['level'], $f['title']], $body['flags']));
    $bad = known_wallets()['sanctioned'][0];
    assert_same('danger', api_scam($bad, api_test_ip(), $rpc)['body']['verdict']);
});

test('whale feed keeps one line per transfer and names both ends', function (): void {
    $row = fn(float $usd) => ['tx' => L_SIG, 'ts' => '2026-01-01T00:00:00.000Z', 'token' => 'SOL', 'token_address' => null, 'amount' => $usd / 50, 'usd' => $usd, 'from' => I_ME, 'to' => L_BANK, 'from_label' => null, 'to_label' => 'x', 'to_type' => 'exchange'];
    $body = api_whales(100000, fn() => ['data' => [$row(200000), $row(400000), ['tx' => '<script>'] + $row(1)]])['body'];
    assert_same(1, count($body['moves']));
    assert_same([400000.0, 'Arkham Exchange', true, false], [$body['moves'][0]['usd'], $body['moves'][0]['to']['name'], $body['moves'][0]['to']['exchange'], $body['moves'][0]['from']['exchange']]);
    assert_same(400, api_whales(5)['status']);
    assert_same(502, api_whales(100000, fn() => null)['status']);
});

test('the worst fall is measured from the high before it', function (): void {
    assert_same([1, 3], array_slice(biggest_fall([1.0, 10.0, 6.0, 2.0, 20.0, 12.0]), 0, 2));
    assert_same('$0.000001967', api_price_text(0.00000196679));
    assert_same('$1,234.50', api_price_text(1234.5));
});

test('a token’s life runs from its launch to today', function (): void {
    api_seed_tokens();
    $tx = fn(string $who, int $t, int $spent, float $got) => ['blockTime' => $t, 'transaction' => ['signatures' => ['s' . $t], 'message' => ['accountKeys' => [['pubkey' => $who, 'signer' => true]]]],
        'meta' => ['fee' => 0, 'preBalances' => [$spent], 'postBalances' => [0], 'preTokenBalances' => [], 'postTokenBalances' => $got > 0 ? [['owner' => $who, 'mint' => M_FAKE, 'uiTokenAmount' => ['amount' => (string) $got, 'decimals' => 0]]] : []]];
    $rpc = api_rpc_fake(['getTransactionsForAddress' => api_ok(['data' => [$tx(I_ME, 1000, 1, 0), $tx(I_OTHER, 4600, 0, 5), $tx(ADDR, 8200, 1000000000, 9)]]), 'getTokenAccountsByOwner' => api_ok(['value' => []])]);
    $candles = fn() => ['candles' => array_map(fn($i, $c) => ['time' => 10000 + $i * 86400, 'close' => $c], range(0, 4), [1.0, 4.0, 2.0, 1.0, 3.0])];
    $body = api_life(M_FAKE, api_test_ip(), $rpc, $candles, 999999999)['body'];
    assert_same(['born', 'buyers', 'start', 'peak', 'crash', 'now'], array_column($body['chapters'], 'kind'));
    assert_same([ADDR], array_column($body['buyers'], 'owner'), 'a free airdrop is not a purchase');
    assert_contains('2 hours later', $body['chapters'][1]['text']);
    assert_contains('4 times', $body['chapters'][3]['text']);
    assert_contains('lost 75%', $body['chapters'][4]['text']);
    assert_contains('25% below the peak', $body['chapters'][5]['text']);
});

test('the new pages and answers have addresses', function (): void {
    foreach (['/api/address/' . ADDR . '/ask' => 'api_ask', '/api/address/' . ADDR . '/at?date=2026-01-01' => 'api_at', '/api/address/' . ADDR . '/week' => 'api_week', '/api/address/' . ADDR . '/clean' => 'api_clean', '/api/clean' => 'api_clean_build', '/api/trace/' . ADDR . '/' . SIG => 'api_trace', '/api/scam/' . ADDR => 'api_scam', '/api/life/' . ADDR => 'api_life', '/api/whales' => 'api_whales', '/hacked/' . ADDR => 'hacked', '/clean' => 'clean', '/scam-check' => 'scam-check', '/whales' => 'whales', '/receipt/' . SIG => 'receipt'] as $path => $type) {
        assert_same($type, route_for($path)['type'], $path);
    }
    assert_contains('<title>Whale feed — Just Another Explorer', og_meta_tags(['type' => 'whales', 'id' => ''], ['REQUEST_URI' => '/whales']));
});
