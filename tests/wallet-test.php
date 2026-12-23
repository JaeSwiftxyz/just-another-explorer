<?php
declare(strict_types=1);

function tokens_n(int $n, bool $zero = false): array
{
    $value = [];
    for ($i = 0; $i < $n; $i++) {
        $value[] = ['account' => ['data' => ['parsed' => ['info' => [
            'mint' => 'mint' . $i,
            'tokenAmount' => ['amount' => $zero ? '0' : (string) ($i + 1), 'decimals' => 0],
        ]]]]];
    }
    return ['result' => ['value' => $value]];
}

test('wallet facts carry balance, owner and holdings', function (): void {
    $facts = wallet_facts(fixture('account-program.json'), tokens_n(2));
    assert_same('0.5', $facts['sol']);
    assert_same(true, $facts['executable']);
    assert_same(2, count($facts['holdings']));
});

test('holdings_are_capped_at_fifty_with_a_count', function (): void {
    $facts = wallet_facts(fixture('account-empty.json'), tokens_n(4000));
    assert_same(50, count($facts['holdings']));
    assert_same(4000, $facts['holding_count']);
});

test('zero balances are dropped but counted', function (): void {
    $facts = wallet_facts(fixture('account-empty.json'), tokens_n(3, true));
    assert_same(0, count($facts['holdings']));
});

test('a missing account is zero balance, not a crash', function (): void {
    $facts = wallet_facts(['result' => ['value' => null]], tokens_n(0));
    assert_same('0', $facts['sol']);
});
