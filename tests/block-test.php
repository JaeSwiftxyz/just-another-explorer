<?php
declare(strict_types=1);

test('block facts come from signatures-only mode', function (): void {
    $facts = block_facts(fixture('block.json'));
    assert_same(481609000, $facts['slot']);
    assert_same(4, $facts['tx_count']);
});

test('skipped_slot_is_reported_as_skipped', function (): void {
    assert_same(['ok' => false, 'reason' => 'skipped'], block_facts(['result' => null]));
});

test('the requested slot wins over parent arithmetic', function (): void {
    $facts = block_facts(fixture('block.json'), 102);
    assert_same(102, $facts['slot']);
});
