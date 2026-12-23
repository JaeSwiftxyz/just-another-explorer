<?php
declare(strict_types=1);

test('the learn library is grouped into categories of real articles', function (): void {
    $cats = learn_categories();
    assert_same(5, count($cats));
    assert_same('Solana basics', $cats[0]['category']);
    $slugs = [];
    foreach ($cats as $cat) {
        assert_not_empty($cat['blurb']);
        assert_greater_than(1, count($cat['articles']));
        foreach ($cat['articles'] as $a) {
            assert_not_empty($a['title']);
            assert_not_empty($a['summary']);
            assert_greater_than(1, count($a['sections']), $a['slug'] . ' needs at least 2 sections');
            $slugs[] = $a['slug'];
        }
    }
    assert_same(count($slugs), count(array_unique($slugs)), 'slugs must be unique');
    assert_same(count($slugs), count(learn_articles()), 'every article is reachable by slug');
});

test('every learn link in the app still lands on an article', function (): void {
    $articles = learn_articles();
    foreach (['why-swaps-fail', 'fees-and-rent', 'token-permissions', 'reclaim-locked-sol', 'address-poisoning', 'what-is-slippage'] as $known) {
        assert_true(isset($articles[$known]), $known . ' is missing');
    }
    $src = (string) file_get_contents(__DIR__ . '/../frontend/src/lib/checkHelp.ts') . (string) file_get_contents(__DIR__ . '/../frontend/src/components/WalletHealth.tsx') . (string) file_get_contents(__DIR__ . '/../frontend/src/components/WhyFailed.tsx');
    preg_match_all('#/learn/([a-z0-9-]+)#', $src, $m);
    assert_not_empty($m[1]);
    foreach (array_unique($m[1]) as $slug) {
        assert_true(isset($articles[$slug]), 'broken link: /learn/' . $slug);
    }
});

test('the learn hub and articles get their own titles', function (): void {
    $hub = og_meta_tags(['type' => 'learn', 'id' => ''], ['HTTP_HOST' => 'jaeswift.xyz', 'REQUEST_URI' => '/explorer/learn']);
    assert_contains('<title>Learn Solana', $hub);
    $a = og_meta_tags(['type' => 'learn', 'id' => 'what-is-solana'], ['HTTP_HOST' => 'jaeswift.xyz', 'REQUEST_URI' => '/explorer/learn/what-is-solana']);
    assert_contains('<title>What is Solana?', $a);
});
