<?php
declare(strict_types=1);

test('an unknown path returns the typed input help', function (): void {
    $out = route_for('/tx/not-an-id');
    assert_same('unknown', $out['type']);
});

test('a signature routes to tx, an address to address, digits to block', function (): void {
    assert_same('tx', route_for('/tx/' . SIG)['type']);
    assert_same('address', route_for('/address/' . ADDR)['type']);
    assert_same('block', route_for('/block/481609000')['type']);
});

test('a search query is normalised before routing', function (): void {
    assert_same('tx', route_for('/search?q=' . urlencode('  ' . SIG . ' '))['type']);
});

test('the api health route is public', function (): void {
    assert_same('healthz', route_for('/api/healthz')['type']);
});

test('a token logo path routes to the logo handler', function (): void {
    $out = route_for('/explorer/logo/token/' . LOGO_TEST_MINT);
    assert_same('logo', $out['type']);
    assert_same(LOGO_TEST_MINT, $out['id']);
    assert_same('logo', route_for('/logo/token/' . LOGO_TEST_MINT)['type']);
    assert_same('unknown', route_for('/logo/token/' . LOGO_TEST_MINT . '/extra')['type']);
});

test('api paths route to their handlers', function (): void {
    assert_same(['type' => 'api_tx', 'id' => SIG], route_for('/explorer/api/tx/' . SIG));
    assert_same('api_address', route_for('/api/address/' . ADDR)['type']);
    assert_same(['type' => 'api_block', 'id' => '481609000'], route_for('/explorer/api/block/481609000'));
    assert_same('api_token', route_for('/explorer/api/token/' . LOGO_TEST_MINT)['type']);
    assert_same(['type' => 'api_network', 'id' => ''], route_for('/explorer/api/network'));
    assert_same('api_validators', route_for('/explorer/api/validators')['type']);
    assert_same('api_explain', route_for('/explorer/api/explain')['type']);
    assert_same('healthz', route_for('/explorer/api/healthz')['type']);
});

test('unknown api paths never reach the page shell', function (): void {
    foreach (['/api', '/api/foo', '/explorer/api/foo', '/explorer/api/foo/bar', '/explorer/api/tx', '/explorer/api/tx/a%2Fb', '/explorer/api/network/x'] as $path) {
        assert_same('api_unknown', route_for($path)['type'], $path);
    }
    assert_same('unknown', route_for('/explorer/apiary')['type']);
});
