<?php
declare(strict_types=1);

function stock_asset(array $more = []): array
{
    return array_replace(['id' => T_BONK, 'name' => 'NVIDIA xStock', 'symbol' => 'NVDAx', 'isVerified' => true, 'usdPrice' => 99.0, 'holderCount' => 7, 'liquidity' => 5000.4,
        'stats24h' => ['buyVolume' => 10.0, 'sellVolume' => 5.0], 'stockData' => ['id' => 'xstocks', 'price' => 100.0, 'underlyingName' => 'Nvidia Corp', 'underlyingSymbol' => 'NVDA']], $more);
}

test('stock tokens show the gap to the real share, and are left out when a price is missing or nobody checked them', function (): void {
    t_tokens();
    $row = stock_row(stock_asset());
    assert_same(['xstocks', true, 'NVDA', 'Nvidia Corp', -1.0, 15.0, 7], [$row['issuer'], $row['listed'], $row['ticker'], $row['company'], $row['gap'], $row['volume'], $row['holders']]);
    $private = stock_row(stock_asset(['name' => 'OpenAI PreStocks', 'usdPrice' => 150.0, 'stockData' => ['id' => 'prestocks', 'price' => 100.0]]));
    assert_same([false, 'OpenAI PreStocks', 50.0], [$private['listed'], $private['company'], $private['gap']]);
    assert_same('Anthropic, PBC', stock_row(stock_asset(['stockData' => ['id' => 'backpack', 'price' => 1.0, 'underlyingName' => 'Anthropic, PBC Class A Common Stock', 'underlyingSymbol' => 'ANT']]))['company']);
    foreach ([['isVerified' => false], ['usdPrice' => null], ['id' => 'nope'], ['stockData' => ['id' => 'xstocks']], ['stockData' => ['id' => 'someone-new', 'price' => 1.0]]] as $bad) {
        assert_same(null, stock_row(stock_asset($bad)));
    }
});

test('the stock list and a token’s own page use the same rows, and a dead feed says so', function (): void {
    t_tokens();
    assert_same([T_BONK], array_column(api_stocks(fn() => [stock_asset(), stock_asset(['usdPrice' => 0]), 'junk'])['body']['stocks'], 'mint'));
    assert_same(502, api_stocks(fn() => null)['status']);
    assert_same('NVDA', stock_for(T_BONK, ['stocks'], fn() => [stock_asset(['id' => API_USDC]), stock_asset()])['ticker']);
    assert_same(null, stock_for(T_BONK, ['stocks'], fn() => null));
    assert_same(null, stock_for(T_BONK, ['verified'], fn() => throw new RuntimeException('an ordinary token costs no extra request')));
    assert_same(['type' => 'api_stocks', 'id' => ''], route_for('/api/stocks'));
    assert_same('stocks', route_for('/stocks')['type']);
});
