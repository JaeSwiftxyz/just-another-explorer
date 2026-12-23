<?php
declare(strict_types=1);

test('model_failure_returns_error_without_facts_loss', function (): void {
    $out = explain('tx', 'sig1', ['instructions' => []], fn() => ['error' => 'HTTP 401']);
    assert_same('', $out['text']);
    assert_same('llm-error', $out['error']);
});

test('a good answer is cached per id', function (): void {
    $calls = 0;
    $send = function () use (&$calls) { $calls++; return ['text' => 'a swap']; };
    explain('tx', 'sig2', ['instructions' => []], $send);
    $out = explain('tx', 'sig2', ['instructions' => []], $send);
    assert_same('a swap', $out['text']);
    assert_same(true, $out['cached']);
    assert_same(1, $calls);
});

test('twelve explanations an hour then a typed retry', function (): void {
    for ($i = 0; $i < 12; $i++) {
        assert_same(true, limits_take('explain', 'ip1')['allowed']);
    }
    $out = limits_take('explain', 'ip1');
    assert_same(false, $out['allowed']);
    assert_greater_than(0, $out['retry_after']);
});

test('lookup limits are per minute', function (): void {
    for ($i = 0; $i < 30; $i++) {
        assert_same(true, limits_take('lookup', 'ip2')['allowed']);
    }
    assert_same(false, limits_take('lookup', 'ip2')['allowed']);
});

test('no key means a typed no-key answer, not a crash', function (): void {
    $out = explain('tx', 'sig3', [], null, ['api_key' => '']);
    assert_same('no-key', $out['error']);
});

test('a block sentence older than an hour is refreshed', function (): void {
    $file = rpc_cache_dir() . '/explain-block-' . sha1('slot1') . '.json';
    file_put_contents($file, json_encode(['text' => 'old']));
    touch($file, time() - 7200);
    $out = explain('block', 'slot1', [], fn() => ['text' => 'new']);
    assert_same('new', $out['text']);
});

test('a transaction sentence never expires', function (): void {
    $file = rpc_cache_dir() . '/explain-tx-' . sha1('sig9') . '.json';
    file_put_contents($file, json_encode(['text' => 'kept']));
    touch($file, time() - 86400 * 30);
    $out = explain('tx', 'sig9', [], fn() => ['text' => 'other']);
    assert_same('kept', $out['text']);
});
