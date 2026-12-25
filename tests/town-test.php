<?php
declare(strict_types=1);

const CT_PUMP = '6EF8rrecthR5Dkzon8Nwu78hRvfCKubJ14M5uBEwF6P';
const CT_KAMINO = 'KLend2g3cP87fffoy8q1mQqGKjrxjC8boSyAYavgmjD';
const CT_JUP = 'JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4';

/** A transaction that runs $outer directly and $inner through another program, which came from a lookup table. */
function ct_tx(string $sig, string $outer, ?string $inner = null, mixed $err = null): array
{
    return [
        'transaction' => ['signatures' => [$sig], 'message' => ['accountKeys' => ['me', CITY_BASICS[4], $outer], 'instructions' => [['programIdIndex' => 1], ['programIdIndex' => 2]]]],
        'meta' => ['err' => $err, 'fee' => 5000, 'loadedAddresses' => ['writable' => ['pool'], 'readonly' => $inner === null ? [] : [$inner]], 'innerInstructions' => $inner === null ? [] : [['index' => 1, 'instructions' => [['programIdIndex' => 4]]]]],
    ];
}

test('the city sends each transaction to the right building, by the programs it really ran', function (): void {
    assert_same(['post', ''], city_place(city_programs(ct_tx('a', CITY_BASICS[0]))));
    assert_same(['meme', 'Pump.fun'], city_place(city_programs(ct_tx('a', 'SomeBot', CT_PUMP))));
    assert_same(['bank', 'Kamino'], city_place([CT_JUP, CT_KAMINO]));
    assert_same(['works', ''], city_place([CITY_BASICS[0], 'SomeBot']));
});

test('a city block counts everybody and shows a fair sample', function (): void {
    $txs = array_map(fn($i) => ct_tx("s$i", $i < 100 ? CT_PUMP : CITY_BASICS[0], null, $i % 4 === 0 ? ['x' => 1] : null), range(0, 119));
    $body = city_block(['blockTime' => 9, 'transactions' => $txs], 77);
    assert_same([77, 120, 30, 100, 20], [$body['slot'], $body['total'], $body['failed'], $body['places']['meme'], $body['places']['post']]);
    assert_same([60, 's0', 's118', 50], [count($body['riders']), $body['riders'][0]['sig'], $body['riders'][59]['sig'], count(array_filter($body['riders'], fn($r) => $r['place'] === 'meme'))]);
    assert_same([], city_block(['transactions' => []], 1)['riders']);
});

test('the city skips empty slots and shares one block between everybody', function (): void {
    @unlink(rpc_cache_dir() . '/city.json');
    $asked = [];
    $rpc = function (string $method, array $params) use (&$asked): array {
        $asked[] = $params[0];
        return match (true) {
            $method === 'getSlot' => ['result' => 100, 'error' => null],
            $params[0] === 98 => ['result' => null, 'error' => 'rpc:Slot 98 was skipped'],
            default => ['result' => ['blockTime' => 5, 'transactions' => [ct_tx('z', CT_PUMP)]], 'error' => null],
        };
    };
    assert_same(97, api_city($rpc)['body']['slot']);
    assert_same(97, api_city(fn() => throw new RuntimeException('the second visitor costs nothing'))['body']['slot']);
    assert_same(3, count($asked));
    @unlink(rpc_cache_dir() . '/city.json');
    assert_same(502, api_city(fn() => ['result' => null, 'error' => 'offline'])['status']);
    assert_same(['type' => 'api_city', 'id' => ''], route_for('/api/city'));
    assert_same('city', route_for('/city')['type']);
});
