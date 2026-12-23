<?php
declare(strict_types=1);

test('token index maps verified mints to symbol, name and icon', function (): void {
    @unlink(meta_index_file());
    @unlink(meta_fail_file());
    meta_reset_cache();
    $calls = 0;
    $fetch = function (string $url) use (&$calls) { $calls++; return file_get_contents(__DIR__ . '/fixtures/tokens-verified.json'); };
    $meta = token_meta('EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v', $fetch);
    assert_same('USDC', $meta['symbol']);
    assert_same('USD Coin', $meta['name']);
    assert_same('https://static.datapi.jup.ag/token-icons/usdc.webp', $meta['icon']);
    assert_same(null, token_meta('unknownmint', $fetch));
    assert_same(1, $calls);
});

test('a stale index survives a failed refresh', function (): void {
    @unlink(meta_index_file());
    @unlink(meta_fail_file());
    meta_reset_cache();
    $good = fn(string $url) => file_get_contents(__DIR__ . '/fixtures/tokens-verified.json');
    token_meta('So11111111111111111111111111111111111111112', $good);
    touch(meta_index_file(), time() - 90000);
    meta_reset_cache();
    $calls = 0;
    $bad = function (string $url) use (&$calls) { $calls++; return '<html>oops</html>'; };
    for ($i = 0; $i < 5; $i++) {
        $meta = token_meta('So11111111111111111111111111111111111111112', $bad);
        assert_same('Wrapped SOL', $meta['name']);
    }
    assert_same(1, $calls);
});

test('malformed upstream json does not break the page', function (): void {
    @unlink(meta_index_file());
    @unlink(meta_fail_file());
    meta_reset_cache();
    $out = meta_fetch_index(fn(string $url) => '<html>oops</html>');
    assert_same([], $out);
});

test('no fetch happens while the index is fresh', function (): void {
    @unlink(meta_index_file());
    @unlink(meta_fail_file());
    meta_reset_cache();
    $calls = 0;
    $fetch = function (string $url) use (&$calls) { $calls++; return file_get_contents(__DIR__ . '/fixtures/tokens-verified.json'); };
    meta_fetch_index($fetch);
    meta_fetch_index($fetch);
    assert_same(1, $calls);
});

test('a failed refresh is remembered so repeated lookups do not refetch', function (): void {
    @unlink(meta_index_file());
    @unlink(meta_fail_file());
    meta_reset_cache();
    $calls = 0;
    $fetch = function (string $url) use (&$calls) { $calls++; return null; };
    for ($i = 0; $i < 10; $i++) {
        assert_same(null, token_meta('mint' . $i, $fetch));
    }
    assert_same(1, $calls);
    assert_true(is_file(meta_fail_file()));
});
