<?php
declare(strict_types=1);
const LOGO_TEST_MINT = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
function logo_seed_meta(string $icon = 'https://static.datapi.jup.ag/token-icons/usdc.webp'): void {
    if (!is_dir(rpc_cache_dir())) mkdir(rpc_cache_dir(), 0775, true);
    file_put_contents(meta_index_file(), json_encode([LOGO_TEST_MINT => ['symbol' => 'USDC', 'name' => 'USD Coin', 'icon' => $icon]]));
    meta_reset_cache();
}
function logo_forget(string $mint = LOGO_TEST_MINT): void {
    @unlink(logo_cache_dir() . '/' . sha1($mint) . '.bin');
    @unlink(logo_cache_dir() . '/' . sha1($mint) . '.json');
    @unlink(logo_cache_dir() . '/' . sha1($mint) . '.fail');
}

test('only allowlisted https icon hosts are accepted', function (): void {
    assert_true(logo_host_allowed('https://static.datapi.jup.ag/a.webp'));
    assert_true(logo_host_allowed('https://arweave.net/x'));
    assert_true(logo_host_allowed('https://abc.arweave.net/x'));
    assert_true(logo_host_allowed('https://abc.mainnet-1.datasprite-cdn.com/x'));
    assert_true(!logo_host_allowed('http://static.datapi.jup.ag/a.webp'));
    assert_true(!logo_host_allowed('https://static.datapi.jup.ag.evil.com/a.webp'));
    assert_true(!logo_host_allowed('https://evil.com/a.png'));
    assert_true(!logo_host_allowed('https://evil-arweave.net/a.png'));
    assert_true(!logo_host_allowed('https://arweave.net.evil.com/a.png'));
    assert_true(!logo_host_allowed('https://evil-mainnet-1.datasprite-cdn.com/a.png'));
});

test('an icon redirect is followed only to another allowed host', function (): void {
    $ok = logo_fetch_follow('https://arweave.net/a', function (string $url) {
        if ($url === 'https://arweave.net/a') {
            return ['status' => 302, 'location' => 'https://abc.arweave.net/a', 'type' => '', 'body' => ''];
        }
        return ['status' => 200, 'type' => 'image/png', 'body' => 'PNG', 'location' => ''];
    });
    assert_same('image/png', $ok['type']);
    assert_same('PNG', $ok['body']);

    $calls = 0;
    $bad = logo_fetch_follow('https://arweave.net/a', function (string $url) use (&$calls) {
        $calls++;
        return ['status' => 302, 'location' => 'https://evil.com/a', 'type' => '', 'body' => ''];
    });
    assert_same(null, $bad);
    assert_same(1, $calls);

    $loop = logo_fetch_follow('https://arweave.net/a', fn(string $url) => ['status' => 302, 'location' => 'https://arweave.net/b', 'type' => '', 'body' => '']);
    assert_same(null, $loop);
});

test('a raster icon is fetched once, cached and served for 30 days', function (): void {
    @unlink(meta_index_file()); logo_seed_meta(); logo_forget();
    $calls = 0;
    $fetch = function (string $url) use (&$calls) { $calls++; return ['type' => 'image/webp', 'body' => 'RIFFxxxx']; };
    $out = logo_resolve(LOGO_TEST_MINT, $fetch);
    assert_same('image/webp', $out['type']);
    assert_same('RIFFxxxx', $out['body']);
    assert_same(2592000, $out['max_age']);
    $again = logo_resolve(LOGO_TEST_MINT, $fetch);
    assert_same('RIFFxxxx', $again['body']);
    assert_same(1, $calls);
});

test('svg, multipart and oversized icons are rejected and not cached', function (): void {
    @unlink(meta_index_file()); logo_seed_meta(); logo_forget();
    $bad = [
        ['type' => 'image/svg+xml', 'body' => '<svg><script>alert(1)</script></svg>'],
        ['type' => 'multipart/form-data', 'body' => 'x'],
        ['type' => 'image/png', 'body' => str_repeat('x', 524289)],
    ];
    foreach ($bad as $reply) {
        logo_forget();
        $out = logo_resolve(LOGO_TEST_MINT, fn(string $url) => $reply);
        assert_same('image/svg+xml', $out['type']);
        assert_same(3600, $out['max_age']);
        assert_same(null, logo_cached(LOGO_TEST_MINT));
    }
});

test('an unlisted host falls back without fetching', function (): void {
    @unlink(meta_index_file()); logo_seed_meta('https://evil.com/logo.png'); logo_forget();
    $called = false;
    $out = logo_resolve(LOGO_TEST_MINT, function (string $url) use (&$called) { $called = true; return null; });
    assert_same(false, $called);
    assert_same('image/svg+xml', $out['type']);
    assert_contains('<svg', $out['body']);
});

test('an unknown mint gets a generic monogram and never fetches', function (): void {
    @unlink(meta_index_file()); logo_seed_meta(); logo_forget('11111111111111111111111111111111');
    $called = false;
    $out = logo_resolve('11111111111111111111111111111111', function () use (&$called) { $called = true; return null; });
    assert_same(false, $called);
    assert_contains('?', $out['body']);
});

test('a failed fetch serves the monogram fallback and is remembered', function (): void {
    @unlink(meta_index_file()); logo_seed_meta(); logo_forget();
    $calls = 0;
    $fetch = function (string $url) use (&$calls) { $calls++; return null; };
    $out = logo_resolve(LOGO_TEST_MINT, $fetch);
    assert_same('image/svg+xml', $out['type']);
    assert_contains('U', $out['body']);
    $again = logo_resolve(LOGO_TEST_MINT, $fetch);
    assert_same('image/svg+xml', $again['type']);
    assert_same(1, $calls);
});

test('logo cache pruning keeps the newest files under the cap', function (): void {
    $dir = logo_cache_dir();
    if (!is_dir($dir)) mkdir($dir, 0775, true);
    for ($i = 0; $i < 3; $i++) {
        $file = $dir . '/prune-' . $i . '.bin';
        file_put_contents($file, str_repeat('x', 1024 * 1024));
        touch($file, time() - (100 - $i));
    }
    logo_cache_prune(2 * 1024 * 1024);
    $left = glob($dir . '/prune-*.bin');
    assert_same(1, count($left));
    assert_contains('prune-2.bin', $left[0]);
});

test('lib code makes no deprecated curl_close calls', function (): void {
    foreach (glob(__DIR__ . '/../lib/*.php') ?: [] as $file) {
        assert_true(!str_contains((string) file_get_contents($file), 'curl_close('), basename($file));
    }
});
