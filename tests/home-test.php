<?php
declare(strict_types=1);

test('home api lists verified trending tokens with honest mint and freeze flags', function (): void {
    api_seed_tokens();
    $token = fn(string $id, array $over) => $over + ['id' => $id, 'symbol' => $id, 'name' => $id, 'isVerified' => true, 'usdPrice' => 2.0, 'stats24h' => ['priceChange' => 3.5], 'audit' => []];
    $jup = fn(string $url) => [
        $token('off', ['audit' => ['mintAuthorityDisabled' => true, 'freezeAuthorityDisabled' => true]]),
        $token('scam', ['isVerified' => null]),
        $token('open', ['mintAuthority' => 'x', 'freezeAuthority' => 'y']),
        $token('unknown', []),
    ];
    $votes = api_rpc_fake(['getVoteAccounts' => api_ok(['current' => array_map(fn($i) => ['votePubkey' => 'v' . $i, 'activatedStake' => 100, 'commission' => 0], range(1, 9)), 'delinquent' => []])]);
    $body = api_home($votes, $jup, fn() => [])['body'];
    assert_same(['off', 'open', 'unknown'], array_column($body['trending'], 'mint'));
    assert_same(['Mint and freeze off', 'Can mint · Can freeze', 'Unchecked'], array_column($body['trending'], 'flags'));
    assert_same(5, count($body['validators']));
    assert_same(4, $body['halt_count']);
});

test('home api still answers when trending and validators fail', function (): void {
    $out = api_home(api_rpc_fake(['getVoteAccounts' => api_fail('offline')]), fn(string $url) => null, fn() => []);
    assert_same(200, $out['status']);
    assert_same([[], [], null], [$out['body']['trending'], $out['body']['validators'], $out['body']['halt_count']]);
});
