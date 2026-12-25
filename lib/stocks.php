<?php
declare(strict_types=1);

/** Stock tokens: what the token costs next to what the real share costs, and who issued it. */

const STOCK_API = 'https://datapi.jup.ag/v1/assets/';
const STOCK_ISSUERS = ['xstocks', 'backpack', 'ondo', 'prestocks', 'tessera'];

/** Null unless both prices are there: without them there is nothing to compare. */
function stock_row(array $asset): ?array
{
    $stock = $asset['stockData'] ?? [];
    $price = (float) ($asset['usdPrice'] ?? 0);
    $share = (float) ($stock['price'] ?? 0);
    $mint = $asset['id'] ?? null;
    if (!($asset['isVerified'] ?? false) || !swap_address($mint) || !in_array($stock['id'] ?? '', STOCK_ISSUERS, true) || $price <= 0 || $share <= 0) {
        return null;
    }
    $ticker = mb_substr((string) ($stock['underlyingSymbol'] ?? ''), 0, 12);
    $day = $asset['stats24h'] ?? [];
    $company = (string) (($stock['underlyingName'] ?? '') ?: ($asset['name'] ?? ''));
    return [
        'mint' => $mint,
        'token' => token_view($mint),
        'issuer' => $stock['id'],
        // only a listed share has a ticker; for a private company the feed gives an estimate
        'listed' => $ticker !== '',
        'ticker' => $ticker,
        'company' => mb_substr(preg_replace('/,?\s+(Class [A-Z]\s+)?(Common Stock|Common Shares?|Ordinary Shares?)\b.*$/iu', '', $company) ?? $company, 0, 80),
        'price' => $price,
        'share' => $share,
        'gap' => round(($price / $share - 1) * 100, 2),
        'holders' => (int) ($asset['holderCount'] ?? 0),
        'volume' => round((float) ($day['buyVolume'] ?? 0) + (float) ($day['sellVolume'] ?? 0)),
        'liquidity' => round((float) ($asset['liquidity'] ?? 0)),
    ];
}

function api_stocks(?callable $get = null): array
{
    $get ??= fn(string $url) => api_jup_get($url, 60);
    $rows = $get(STOCK_API . 'toptraded/24h?tags=stocks&limit=100');
    if (!is_array($rows) || !array_is_list($rows)) {
        return api_error(502, 'offline');
    }
    return api_ok_body(['stocks' => array_values(array_filter(array_map(fn($r) => is_array($r) ? stock_row($r) : null, $rows)))]);
}

/** The same comparison for one token's own page, or null when it is not a stock token. */
function stock_for(string $mint, array $tags, ?callable $get = null): ?array
{
    if (!in_array('stocks', $tags, true)) {
        return null;
    }
    $get ??= fn(string $url) => api_jup_get($url, 60);
    foreach ($get(STOCK_API . 'search?query=' . rawurlencode($mint)) ?? [] as $asset) {
        if (is_array($asset) && ($asset['id'] ?? '') === $mint) {
            return stock_row($asset);
        }
    }
    return null;
}
