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

test('learn figures exist, live links are internal, and the glossary has entries', function (): void {
    $root = dirname(__DIR__);
    $glossary = json_decode((string) file_get_contents($root . '/lib/glossary.json'), true);
    assert_greater_than(15, count($glossary));
    assert_same(count($glossary), count(array_unique(array_column($glossary, 'slug'))));
    $figures = 0;
    $diagrams = [];
    foreach (learn_articles() as $slug => $a) {
        foreach ($a['figures'] ?? [] as $f) {
            $figures++;
            assert_true(is_file($root . '/frontend/public/' . $f['src']), 'missing figure file ' . $f['src']);
            assert_not_empty($f['alt']);
            assert_not_empty($f['marks']);
        }
        if (isset($a['diagram'])) $diagrams[] = $a['diagram'];
        if (isset($a['live'])) {
            assert_greater_than(1, strlen($a['live']['label']));
            assert_same(1, preg_match('#^/(tx|address|token|network)/[1-9A-HJ-NP-Za-km-z]+$#', $a['live']['href']), $slug . ' live link');
        }
        assert_true(!isset($a['calculator']) || in_array($a['calculator'], ['slippage', 'fees', 'stake'], true));
    }
    assert_greater_than(3, $figures);
    assert_same(['blocks', 'epoch', 'swap', 'transaction', 'wallet'], (function () use ($diagrams) { sort($diagrams); return $diagrams; })());
    $meta = og_meta_tags(['type' => 'learn', 'id' => 'glossary'], ['HTTP_HOST' => 'jaeswift.xyz', 'REQUEST_URI' => '/explorer/learn/glossary']);
    assert_contains('<title>Solana glossary', $meta);
});

test('new guides cover nfts, stocks, bridges, moving SOL and drained wallets', function (): void {
    $a = learn_articles();
    foreach (['nfts-on-solana', 'tokenized-stocks', 'what-is-a-bridge', 'how-to-move-sol-to-your-own-wallet', 'how-wallets-get-drained'] as $slug) {
        assert_true(isset($a[$slug]), $slug);
    }
});

