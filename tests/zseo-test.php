<?php
declare(strict_types=1);

test('every public page has its own title, a description that fits and real words for readers without JavaScript', function (): void {
    $titles = [];
    foreach (seo_pages() as $path => $page) {
        $route = route_for($path);
        assert_same(200, seo_status($route, $path), $path);
        assert_true(seo_listed($route, $path), "$path should be listed");
        $meta = og_meta_tags($route, ['REQUEST_URI' => $path . '?ref=x']);
        assert_contains('<title>' . htmlspecialchars($page['title'], ENT_QUOTES) . '</title>', $meta);
        assert_contains('<link rel="canonical" href="https://justanotherexplorer.com' . $path . '">', $meta);
        assert_true(!str_contains($meta, 'noindex'), $path);
        assert_true(mb_strlen($page['description']) <= 185, "$path description is too long: " . mb_strlen($page['description']));
        assert_contains('<h1>' . htmlspecialchars($page['heading'], ENT_QUOTES) . '</h1>', seo_body($route, $path, []));
        $titles[] = $page['title'];
    }
    assert_same(count($titles), count(array_unique($titles)));
});

test('a guide is sent whole, with links to the others', function (): void {
    $path = '/learn/what-is-solana';
    $body = seo_body(route_for($path), $path, []);
    assert_contains('A shared public record', $body);
    assert_contains('href="/learn/tokenized-stocks"', $body);
    assert_contains('"@type":"BreadcrumbList"', seo_schema(route_for($path), $path));
    assert_contains('og/page/learn.what-is-solana.png', og_meta_tags(route_for($path), ['REQUEST_URI' => $path]));
    assert_same('What is Solana?', og_card_data('page', 'learn.what-is-solana')['title']);
});

test('a token page is a token and not a wallet, and one nobody checked stays out of search', function (): void {
    assert_same(['type' => 'token', 'id' => T_BONK], route_for('/token/' . T_BONK));
    t_tokens();
    $route = route_for('/token/' . T_BONK);
    assert_true(seo_listed($route, '/token/' . T_BONK));
    assert_contains('<title>Bonk Price, Chart and Safety Check', og_meta_tags($route, ['REQUEST_URI' => '/token/' . T_BONK]));
    assert_same('USDC (USD Coin)', token_title(token_view(API_USDC)));
    assert_same(false, seo_listed(['type' => 'token', 'id' => I_ME], '/token/' . I_ME));
});

test('missing pages say 404 and pages about one wallet are kept out of search', function (): void {
    foreach (['/nonsense', '/learn/not-a-guide', '/tx/short', '/wp-login.php'] as $path) {
        assert_same(404, seo_status(route_for($path), seo_path($path)), $path);
        assert_contains('Page not found', og_meta_tags(route_for($path), ['REQUEST_URI' => $path]) . seo_body(route_for($path), $path, []));
    }
    $mine = '/card/' . I_ME;
    assert_contains('og/page/card.png', og_meta_tags(route_for($mine), ['REQUEST_URI' => $mine]));
    assert_contains('<h1>Just Another Trading Card</h1>', seo_body(route_for($mine), $mine, []));
    $film = '/address/' . I_ME . '/victory-lap';
    assert_contains('<h1>Victory lap</h1>', seo_body(route_for($film), $film, []));
    foreach (['/search?q=x' => 200, '/' => 200, '/card/' . I_ME => 200, '/clean/' . I_ME => 200, '/address/' . I_ME . '/victory-lap' => 200] as $uri => $status) {
        assert_same($status, seo_status(route_for($uri), seo_path($uri)), $uri);
        assert_same($uri === '/', seo_listed(route_for($uri), seo_path($uri)), $uri);
    }
    assert_same('/clean', seo_path('/explorer/clean/?a=1'));
});

test('robots.txt lets shared links be read, and the sitemap lists pages worth finding', function (): void {
    $robots = seo_robots();
    assert_contains("User-agent: *\nDisallow: /tx/\nDisallow: /address/", $robots);
    assert_contains("User-agent: Perplexity-User\nDisallow:\n", $robots);
    assert_contains('Sitemap: https://justanotherexplorer.com/sitemap.xml', $robots);
    foreach (array_keys(seo_pages()) as $path) {
        assert_same([], array_filter(SEO_PRIVATE, fn($p) => str_starts_with($path, $p)), "$path is blocked by robots.txt");
    }
    @unlink(rpc_cache_dir() . '/sitemap.xml');
    t_tokens();
    $map = seo_sitemap(fn() => [['id' => T_BONK], ['id' => I_ME], 'junk'], fn() => []);
    assert_contains('<loc>https://justanotherexplorer.com/</loc>', $map);
    assert_contains('<loc>https://justanotherexplorer.com/learn/what-is-solana</loc>', $map);
    assert_contains('/token/' . T_BONK . '</loc>', $map);
    assert_true(!str_contains($map, I_ME));
    assert_same(false, is_file(rpc_cache_dir() . '/sitemap.xml'));
    assert_true(simplexml_load_string($map) !== false);
});
