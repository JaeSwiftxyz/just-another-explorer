<?php
declare(strict_types=1);

test('detects a signature, an address, a slot and a name', function (): void {
    assert_same('tx', sol_detect(SIG)['type']);
    assert_same('address', sol_detect(ADDR)['type']);
    assert_same('block', sol_detect('481609000')['type']);
    assert_same('unknown', sol_detect('jae.sol')['type']);
    assert_same('unknown', sol_detect('not-an-id')['type']);
});

test('a short base58 string is not a signature', function (): void {
    assert_same('address', sol_detect('Vote111111111111111111111111111111111111111')['type']);
});

test('formats lamports as SOL with trimming', function (): void {
    assert_same('0.0005', sol_sol(500000));
    assert_same('1', sol_sol(1000000000));
    assert_same('0', sol_sol(0));
});

test('formats fractional SOL without float noise', function (): void {
    assert_same('0.001121177', sol_sol(1121177));
});

test('names the programs we know and shortens the rest', function (): void {
    assert_same('System Program', sol_program_name('11111111111111111111111111111111'));
    assert_same('Jupiter v6', sol_program_name(ADDR));
    assert_same('SPL Token', sol_program_name('TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA'));
    assert_same('Token-2022', sol_program_name('TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb'));
    assert_same('1111111…11112', sol_program_name('11111111111111111111111111111112'));
});

test('the real squads programs are named and the bogus id is not', function (): void {
    assert_same('Squads v4', sol_program_name('SQDS4ep65T869zMMBKyuUq6aD6EgTu8psMjkvj52pCf'));
    assert_same('Squads v3', sol_program_name('SMPLecH534NA9acpos4G6x7uf3LWbCAwZQE9e8ZekMu'));
    assert_same('SMPLecH…q4N8v', sol_program_name('SMPLecHnA4p5pWqF4h6C8H8p4Z5rN1a1dZ4hW6q4N8v'));
});
