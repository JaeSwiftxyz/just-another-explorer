<?php
declare(strict_types=1);

const EXP_VOTE = 'KRAKEnMdmT4EfM8ykTFH6yLoCd5vNLcQvJwF66Y2dag';

test('stakewiz index parses names, logos and survives a failed refresh', function (): void {
    @unlink(validators_file());
    @unlink(validators_fail_file());
    validators_reset_cache();
    $raw = json_encode([[
        'vote_identity' => EXP_VOTE,
        'name' => 'Kraken 1',
        'image' => 'https://media.stakewiz.com/kraken.png',
        'website' => 'https://www.kraken.com',
        'ip_city' => 'London',
        'ip_country' => 'GB',
        'uptime' => 99.9,
        'skip_rate' => 0.1,
        'version' => '2.1.0',
        'client' => 'Agave',
        'is_jito' => true,
        'rank' => 5,
    ]]);
    $index = validators_index(fn(string $url) => $raw);
    assert_same('Kraken 1', $index[EXP_VOTE]['name']);
    assert_same('https://media.stakewiz.com/kraken.png', $index[EXP_VOTE]['image']);
    assert_true($index[EXP_VOTE]['jito']);
    touch(validators_file(), time() - 90000);
    validators_reset_cache();
    $calls = 0;
    $again = validators_index(function (string $url) use (&$calls) { $calls++; return null; });
    assert_same('Kraken 1', $again[EXP_VOTE]['name']);
    assert_same(1, $calls);
});

test('validators list carries StakeWiz names and logo urls', function (): void {
    $rpc = api_rpc_fake(['getVoteAccounts' => api_ok([
        'current' => [['votePubkey' => EXP_VOTE, 'commission' => 5, 'activatedStake' => 2000000000]],
        'delinquent' => [],
    ])]);
    $sw = fn() => validators_parse(json_encode([[
        'vote_identity' => EXP_VOTE,
        'name' => 'Kraken 1',
        'image' => 'https://media.stakewiz.com/kraken.png',
        'website' => 'https://www.kraken.com',
        'ip_country' => 'GB',
        'uptime' => 99.5,
        'skip_rate' => 0.2,
        'version' => '2.1.0',
        'client' => 'Agave',
        'is_jito' => false,
        'rank' => 3,
    ]]));
    $out = api_validators($rpc, $sw);
    $v = $out['body']['validators'][0];
    assert_same('Kraken 1', $v['name']);
    assert_same('/explorer/logo/validator/' . EXP_VOTE, $v['logo']);
    assert_same('https://www.kraken.com', $v['website']);
    assert_same('GB', $v['country']);
    assert_same(99.5, $v['uptime']);
    assert_same('Agave', $v['client']);
    assert_same(false, $v['jito']);
});

test('validator detail api merges on-chain stake with StakeWiz metadata', function (): void {
    $rpc = api_rpc_fake(['getVoteAccounts' => api_ok([
        'current' => [['votePubkey' => EXP_VOTE, 'commission' => 5, 'activatedStake' => 2000000000]],
        'delinquent' => [],
    ])]);
    $sw = fn() => [EXP_VOTE => ['name' => 'Kraken 1', 'image' => 'https://media.stakewiz.com/kraken.png', 'website' => 'https://www.kraken.com', 'city' => 'London', 'country' => 'GB', 'uptime' => 99.5, 'skip_rate' => 0.2, 'version' => '2.1.0', 'client' => 'Agave', 'jito' => true, 'rank' => 3]];
    $out = api_validator(EXP_VOTE, $rpc, $sw);
    assert_same(200, $out['status']);
    assert_same('Kraken 1', $out['body']['name']);
    assert_same('2', $out['body']['stake_sol']);
    assert_same(100.0, $out['body']['share_pct']);
    assert_same(5, $out['body']['commission']);
    assert_same(true, $out['body']['jito']);
    assert_same('London', $out['body']['city']);

    assert_same(404, api_validator('Vote111111111111111111111111111111111111111', $rpc, fn() => [])['status']);
    assert_same(400, api_validator('nope', $rpc, $sw)['status']);
    assert_same(502, api_validator(EXP_VOTE, api_rpc_fake(['getVoteAccounts' => api_fail('offline')]), $sw)['status']);
});

test('search api matches mints, symbols and names from the verified index', function (): void {
    $index = fn() => [
        API_USDC => ['symbol' => 'USDC', 'name' => 'USD Coin', 'icon' => 'https://static.datapi.jup.ag/u.webp'],
        'So11111111111111111111111111111111111111112' => ['symbol' => 'SOL', 'name' => 'Wrapped SOL', 'icon' => ''],
    ];
    $hit = api_search('usd', $index);
    assert_same(1, count($hit['body']['tokens']));
    assert_same('USDC', $hit['body']['tokens'][0]['symbol']);
    assert_same('/explorer/logo/token/' . API_USDC, $hit['body']['tokens'][0]['logo']);
    assert_same('SOL', api_search('wrapped', $index)['body']['tokens'][0]['symbol']);
    assert_same([], api_search('u', $index)['body']['tokens']);
    assert_same('USDC', api_search(API_USDC, $index)['body']['tokens'][0]['symbol']);
});

test('token chart api reads jupiter candles for every range', function (): void {
    $seen = [];
    $http = function (string $url, int $ttl) use (&$seen) {
        $seen[] = [$url, $ttl];
        return ['candles' => [
            ['time' => 1798016400, 'open' => 1.1, 'high' => 1.2, 'low' => 1.0, 'close' => 1.15, 'volume' => 5],
            ['time' => 1798012800, 'open' => 1.0, 'high' => 1.1, 'low' => 0.9, 'close' => 1.05, 'volume' => 4],
        ]];
    };
    $out = api_token_chart(API_USDC, '24h', $http);
    assert_same(200, $out['status']);
    assert_same([1798012800, 1798016400], array_column($out['body']['points'], 't'));
    assert_same(1.15, $out['body']['points'][1]['c']);
    assert_contains('datapi.jup.ag/v2/charts/' . API_USDC . '?interval=15_MINUTE', $seen[0][0]); assert_contains('candles=96', $seen[0][0]);
    assert_same(8, $seen[0][1]);
    api_token_chart(API_USDC, '7d', $http); assert_contains('interval=15_MINUTE', end($seen)[0]); assert_contains('candles=672', end($seen)[0]);
    api_token_chart(API_USDC, '30d', $http); assert_contains('interval=1_HOUR', end($seen)[0]); assert_contains('candles=720', end($seen)[0]);
    api_token_chart(API_USDC, '1y', $http); assert_contains('candles=365', end($seen)[0]);
    assert_same(400, api_token_chart(API_USDC, '2y', $http)['status']);
    assert_same(400, api_token_chart('nope', '24h', $http)['status']);
    assert_same(502, api_token_chart(API_USDC, '24h', fn($u, $t) => null)['status']);
    assert_same([], api_token_chart(API_USDC, '24h', fn($u, $t) => ['candles' => []])['body']['points']);
});

test('tx and address apis add USD values from batch prices', function (): void {
    api_seed_tokens();
    api_forget_sentences();
    $prices = function (string $url): array {
        parse_str((string) parse_url($url, PHP_URL_QUERY), $q);
        $out = [];
        foreach (explode(',', (string) ($q['ids'] ?? '')) as $id) {
            $out[$id] = ['usdPrice' => $id === SOL_MINT ? 50.0 : 2.0];
        }
        return $out;
    };
    $rpc = api_rpc_fake(['getTransaction' => api_ok(fixture('tx-swap.json')['result'])]);
    $tx = api_tx(SIG, api_test_ip(), $rpc, api_fake_writer('A swap.'), $prices);
    assert_same(200, $tx['status']);
    assert_true(is_array($tx['body']['accounts']));
    assert_true(array_key_exists('compute_units', $tx['body']));
    assert_same(50.0, ((array) $tx['body']['prices'])[SOL_MINT]);
    $move = $tx['body']['token_moves'][0];
    $price = $move['mint'] === SOL_MINT ? 50.0 : 2.0;
    assert_same(round((float) $move['amount'] * $price, 2), $move['usd']);
    assert_same(round((float) $tx['body']['fee'] * 50.0, 4), $tx['body']['fee_usd']);

    $map = [
        'getAccountInfo' => api_ok(fixture('account-empty.json')['result']),
        'getTokenAccountsByOwner' => api_ok(['value' => [
            ['account' => ['data' => ['parsed' => ['info' => ['mint' => API_USDC, 'tokenAmount' => ['amount' => '1500000', 'decimals' => 6]]]]]],
        ]]),
        'getSignaturesForAddress' => api_ok([]),
    ];
    $addr = api_address(ADDR, api_test_ip(), api_rpc_fake($map), $prices);
    assert_same(200, $addr['status']);
    assert_true(array_key_exists('sol_usd', $addr['body']));
    assert_same(3.0, $addr['body']['holdings'][0]['usd']);
    api_forget_sentences();
});

test('block api returns signatures and neighbour slots', function (): void {
    api_forget_sentences();
    $rpc = api_rpc_fake(['getBlock' => api_ok(fixture('block.json')['result'])]);
    $out = api_block('481609000', api_test_ip(), $rpc, api_fake_writer('A block.'));
    assert_same(200, $out['status']);
    assert_same(true, is_array($out['body']['signatures']));
    assert_true(count($out['body']['signatures']) <= 20);
    assert_same((int) $out['body']['parent'], $out['body']['prev_slot']);
    assert_same(481609001, $out['body']['next_slot']);
    api_forget_sentences();
});

test('share cards render PNG bytes and meta tags point at the card', function (): void {
    $png = card_draw(card_for('home', '', og_default_card()))->png();
    assert_same("\x89PNG\r\n\x1a\n", substr($png, 0, 8));
    $img = og_image('home', '');
    assert_same('image/png', $img['type']);
    assert_same("\x89PNG\r\n\x1a\n", substr($img['body'], 0, 8));
    $meta = og_meta_tags(['type' => 'network', 'id' => ''], ['HTTP_HOST' => 'jaeswift.xyz', 'REQUEST_URI' => '/explorer/network']);
    assert_contains('<title>Solana Network Status', $meta);
    assert_contains('property="og:image" content="https://jaeswift.xyz/explorer/og/page/network.png"', $meta);
    assert_contains('name="twitter:card" content="summary_large_image"', $meta);
    $txMeta = og_meta_tags(['type' => 'home', 'id' => ''], ['HTTP_HOST' => 'jaeswift.xyz', 'REQUEST_URI' => '/explorer/']);
    assert_contains('<title>Solana Explorer in Plain English', $txMeta);
});

test('validator logos are proxied through the allowlisted logo cache', function (): void {
    @unlink(validators_file());
    @unlink(validators_fail_file());
    validators_reset_cache();
    file_put_contents(validators_file(), json_encode([EXP_VOTE => ['name' => 'Kraken 1', 'image' => 'https://media.stakewiz.com/kraken.png', 'website' => '', 'city' => '', 'country' => '', 'uptime' => null, 'skip_rate' => null, 'version' => '', 'client' => '', 'jito' => false, 'rank' => null]]));
    @unlink(logo_cache_dir() . '/' . sha1('validator-' . EXP_VOTE) . '.bin');
    @unlink(logo_cache_dir() . '/' . sha1('validator-' . EXP_VOTE) . '.json');
    @unlink(logo_cache_dir() . '/' . sha1('validator-' . EXP_VOTE) . '.fail');
    assert_true(logo_host_allowed('https://media.stakewiz.com/kraken.png'));
    $out = logo_resolve_validator(EXP_VOTE, fn(string $url) => ['type' => 'image/png', 'body' => 'PNGDATA']);
    assert_same('image/png', $out['type']);
    assert_same('PNGDATA', $out['body']);
});
