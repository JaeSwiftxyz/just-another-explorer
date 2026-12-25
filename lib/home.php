<?php
declare(strict_types=1);

/** The homepage's extra blocks in one cached answer: trending tokens and top validators. */

const TTL_TRENDING = 300;

/** Short on-chain flags from Jupiter. Missing data reads as unchecked, never as fine. */
function trending_flags(array $token): string
{
    $flags = array_filter([
        !empty($token['mintAuthority']) ? 'Can mint' : null,
        !empty($token['freezeAuthority']) ? 'Can freeze' : null,
    ]);
    if ($flags !== []) {
        return implode(' · ', $flags);
    }
    $audit = $token['audit'] ?? [];
    return ($audit['mintAuthorityDisabled'] ?? false) === true && ($audit['freezeAuthorityDisabled'] ?? false) === true
        ? 'Mint and freeze off'
        : 'Unchecked';
}

function api_home(?callable $rpc = null, ?callable $jup = null, ?callable $sw = null): array
{
    $jup ??= fn(string $url) => api_jup_get($url, TTL_TRENDING);
    $trending = [];
    $spark = [];
    $to = intdiv(time(), TTL_TRENDING) * TTL_TRENDING * 1000;
    foreach ($jup('https://lite-api.jup.ag/tokens/v2/toptrending/24h?limit=30') ?? [] as $token) {
        // trending lists attract scam coins, so verified tokens only
        if (($token['isVerified'] ?? false) !== true || !is_string($token['id'] ?? null)) {
            continue;
        }
        // one slow chart must not hold up the homepage: after a miss the rest go without
        $chart = $spark === null ? null : $jup('https://datapi.jup.ag/v2/charts/' . $token['id'] . '?interval=1_HOUR&to=' . $to . '&candles=24');
        $spark = is_array($chart) ? array_map('floatval', array_column($chart['candles'] ?? [], 'close')) : null;
        $trending[] = [
            'mint' => $token['id'],
            'symbol' => (string) ($token['symbol'] ?? ''),
            'name' => (string) ($token['name'] ?? ''),
            'logo' => token_view($token['id'])['logo'],
            'price_usd' => $token['usdPrice'] ?? null,
            'change_24h' => $token['stats24h']['priceChange'] ?? null,
            'flags' => trending_flags($token),
            'spark' => $spark,
        ];
        if (count($trending) === 8) {
            break;
        }
    }

    $all = api_validators($rpc, $sw);
    $ok = $all['status'] === 200;
    return api_ok_body([
        'trending' => $trending,
        'validators' => $ok ? array_slice($all['body']['validators'], 0, 5) : [],
        'halt_count' => $ok ? $all['body']['halt_count'] : null,
    ]);
}
