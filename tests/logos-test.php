<?php
declare(strict_types=1);

test('a monogram tile escapes its letter and picks a palette colour', function (): void {
    $html = logo_monogram('<x>', 'seed1');
    assert_contains('logo-mono', $html);
    assert_contains('&lt;', $html);
    assert_not_contains('<x>', $html);
    assert_contains('aria-hidden="true"', $html);
    assert_contains('U', logo_monogram('USDC', 'm1'));
    assert_contains('?', logo_monogram('', ''));
});

test('every known program has an existing local mark and unknown ones have none', function (): void {
    foreach ([
        '11111111111111111111111111111111',
        'JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4',
        '675kPX9MHTjS2zt1qfr1NYHuzeLXfQM9H24wFSUt1Mp8',
        'whirLbMiicVdio4qvUfM5KAg6Ct8VwpYzGff3uctyCc',
        'metaqbxxUerdq28cj1RbAWkYQm3ybzjb6a8bt518x1s',
        'SQDS4ep65T869zMMBKyuUq6aD6EgTu8psMjkvj52pCf',
        'SMPLecH534NA9acpos4G6x7uf3LWbCAwZQE9e8ZekMu',
    ] as $id) {
        $path = program_logo($id);
        assert_not_empty($path);
        assert_true(is_file(__DIR__ . '/../' . $path), $id);
        assert_contains('<img class="logo"', program_logo_html($id));
    }
    assert_same(null, program_logo('11111111111111111111111111111112'));
    assert_same('', program_logo_html('11111111111111111111111111111112'));
});
