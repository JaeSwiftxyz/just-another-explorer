<?php
declare(strict_types=1);

test('a swap yields instructions, signers, fee and token moves', function (): void {
    $facts = tx_facts(fixture('tx-swap.json'));
    assert_same('0.001121177', $facts['fee']);
    assert_same(true, $facts['success']);
    assert_same(8, count($facts['instructions']));
    assert_same('System Program', $facts['instructions'][0]['program']);
    assert_same(1, count($facts['signers']));
    assert_same('out', $facts['sol_moves'][0]['direction']);
});

test('failed_transaction_carries_its_reason', function (): void {
    $facts = tx_facts(fixture('tx-failed.json'));
    assert_same(false, $facts['success']);
    assert_true(str_starts_with(strtolower($facts['error']), 'custom program error'));
    assert_not_empty($facts['log_tail']);
});

test('tx_error_result_is_not_a_transaction', function (): void {
    assert_same(['ok' => false, 'reason' => 'not-found'], tx_facts(['result' => null]));
});

test('a versioned transaction with lookup tables still decodes', function (): void {
    $facts = tx_facts(fixture('tx-alt.json'));
    assert_not_empty($facts['instructions']);
});

test('token movements are signed and decimalised', function (): void {
    $facts = tx_facts(fixture('tx-swap.json'));
    foreach ($facts['token_moves'] as $move) {
        assert_not_empty($move['mint']);
        assert_not_empty($move['direction']);
    }
});

test('zero decimal amounts keep their trailing zeros', function (): void {
    assert_same('10', sol_shift('10', 0));
    assert_same('1000', sol_shift('1000', 0));
    assert_same('1010', sol_shift('1010', 0));
    assert_same('1', sol_shift('1', 0));
});

test('huge uint64 amounts shift without float loss', function (): void {
    assert_same('18446744073.709551615', sol_shift('18446744073709551615', 9));
});

test('string form account keys still yield signers and sol moves', function (): void {
    $facts = tx_facts(fixture('tx-alt.json'));
    assert_not_empty($facts['signers']);
    assert_not_empty($facts['sol_moves']);
});
