<?php
declare(strict_types=1);

function lap_tx(int $t, array $sol, array $pre = [], array $post = [], array $more = []): array
{
    return ['blockTime' => $t] + p_tx('s' . $t, $sol, $pre, $post, $more);
}

/** Bought for 1 SOL on day 10, sold a minute later for 5 SOL, bought again on day 12 and sold for almost nothing. */
function lap_wallet(): array
{
    $d = fn(int $day, int $s = 0) => $day * 86400 + $s;
    $some = [[I_ME, I_OTHER, '1000000']];
    return [
        lap_tx($d(13), [I_ME => [5000, 0]], [], [], ['err' => ['InstructionError' => [0, 'x']]]),
        lap_tx($d(12, 60), [I_ME => [1000005000, 1100000000]], $some, []),
        lap_tx($d(12), [I_ME => [3000005000, 1000000000]], [], $some),
        lap_tx($d(10, 60), [I_ME => [1000005000, 6000000000]], $some, []),
        lap_tx($d(10), [I_ME => [2000005000, 1000000000]], [], $some),
    ];
}

function lap_sol_price(string $url): array
{
    $asked = json_decode((string) substr(rawurldecode($url), strpos(rawurldecode($url), '{') ?: 0), true);
    return ['coins' => array_map(fn($times) => ['prices' => array_map(fn($t) => ['timestamp' => $t, 'price' => 100.0], $times)], $asked)];
}

test('a wallet film is read in steps: progress first, then the facts, then a saved copy', function (): void {
    api_seed_tokens();
    $pages = ['' => [array_slice(lap_wallet(), 0, 2), 'p2'], 'p2' => [array_slice(lap_wallet(), 2), null]];
    $calls = [];
    $rpc = function (string $method, array $params) use ($pages, &$calls): array {
        $calls[] = $params[1]['paginationToken'] ?? '';
        [$data, $next] = $pages[$params[1]['paginationToken'] ?? ''];
        return api_ok(['data' => $data, 'paginationToken' => $next]);
    };
    $http = fn(string $url) => str_contains($url, 'perps-api') ? ['count' => 0, 'dataList' => []] : ['candles' => array_map(fn($i) => ['time' => 864000 + $i * 10, 'close' => 1 + $i], range(0, 6))];
    $ask = fn() => api_lap(I_ME, '10.7.7.1', $rpc, $http, fn() => [], lap_sol_price(...), fn() => 'me.sns', 2000000, 0.0)['body'];
    assert_same(['ok' => true, 'done' => false, 'read' => 2, 'stage' => 'history'], $ask());
    assert_same(['ok' => true, 'done' => false, 'read' => 5, 'stage' => 'perps'], $ask());
    assert_same('prices', $ask()['stage']);
    $body = $ask();
    assert_same([true, 'me.sns', 5, true, 1, 3, 2, 1], [$body['done'], $body['name'], $body['tx_count'], $body['complete'], $body['failed'], $body['active'], $body['streak'], $body['gap']]);
    assert_same([[2, 0, 2, 1], 10, 4, 1, null], [$body['days'], $body['days_from'], $body['swaps'], $body['coins'], $body['perps']]);
    assert_same([100.0, 500.0, 864000, 864060], [$body['best']['cost'], $body['best']['got'], $body['best']['from'], $body['best']['t']]);
    assert_same([[0.0, 1.0], [1.0, 7.0]], array_map(fn($p) => array_map(floatval(...), $p), [$body['best']['line'][0], $body['best']['line'][6]]));
    assert_same([200.0, 10.0, null], [$body['worst']['cost'], $body['worst']['got'], $body['worst']['line']], 'the same coin fell, so a rising line is not shown');
    assert_same(['', 'p2'], $calls);
    $ask();
    assert_same(2, count($calls), 'the saved copy is used');
});

test('leveraged trades give runs, days and liquidations, and nothing is made up without them', function (): void {
    $row = fn(int $day, float $pnl, string $type = 'Market') => lap_perps_row(['createdTime' => $day * 86400 + abs((int) $pnl), 'size' => '1000', 'fee' => '1.5', 'pnl' => (string) $pnl, 'action' => 'Decrease', 'orderType' => $type, 'positionName' => 'SOL-PERP', 'side' => 'long']);
    $open = lap_perps_row(['createdTime' => 1, 'size' => '1000', 'fee' => '1', 'pnl' => null, 'action' => 'Increase', 'orderType' => 'Market', 'positionName' => 'SOL-PERP', 'side' => 'long']);
    $p = lap_perps([$row(3, -9), $row(1, 5), $row(1, 7), $open, $row(3, -30, 'Liquidation'), $row(2, 4)]);
    assert_same([5, 3, 6000.0, 8.5], [$p['closes'], $p['wins'], $p['volume'], $p['fees']]);
    assert_same([[5.0, 7.0, 4.0], [-9.0, -30.0], true], [$p['win_run'], $p['loss_run'], $p['loss_day']]);
    assert_same([1, 12.0, 3, -39.0], [$p['best_day']['day'], $p['best_day']['usd'], $p['worst_day']['day'], $p['worst_day']['usd']]);
    assert_same([['SOL', 'long', 30.0]], $p['liquidations']);
    assert_same(null, lap_perps([]));
    assert_same(null, lap_perps([$row(1, 5)])['worst_day'], 'a wallet that never lost has no worst day');
});

test('sold too early needs a verified coin that is worth clearly more today', function (): void {
    t_tokens();
    $trades = [['t' => 1000, 'in' => [T_BONK => 100.0], 'out' => [API_USDC => 50.0]], ['t' => 5000, 'in' => [API_USDC => 60.0], 'out' => [T_BONK => 100.0]]];
    $at = fn(float $price) => lap_sales($trades, [], fn() => [T_BONK => $price], fn() => null, 9000);
    assert_same([0.6, 2.0, 140.0], [$at(2.0)['early']['sold'], $at(2.0)['early']['now'], $at(2.0)['early']['missed']]);
    assert_same(null, $at(0.62)['early']);
    assert_same([60.0, null], [$at(2.0)['best']['got'], $at(2.0)['worst']], 'one good sale is not also the worst one');
});

test('the film pages and their data have routes, and a bad address is refused', function (): void {
    assert_same(['type' => 'api_lap', 'id' => I_ME], route_for('/explorer/api/address/' . I_ME . '/lap'));
    assert_same(['type' => 'victory-lap', 'id' => I_ME], route_for('/address/' . I_ME . '/victory-lap'));
    assert_contains('Walk of shame', og_meta_tags(route_for('/address/' . I_ME . '/walk-of-shame'), []));
    assert_same(400, api_lap('nope', '10.7.7.2')['status']);
});
