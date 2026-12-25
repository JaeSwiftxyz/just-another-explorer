<?php
declare(strict_types=1);

/** New transactions for an open wallet page, a few seconds after they land. */

const TTL_LIVE = 4;
const LIVE_MAX = 5;

/** With no $after it only says where "now" is; after that, everything newer, oldest first. */
function api_live(string $id, string $after, string $ip, ?callable $rpc = null, ?callable $prices = null, ?callable $sw = null): array
{
    if (sol_detect($id)['type'] !== 'address' || !sol_base58($id) || ($after !== '' && sol_detect($after)['type'] !== 'tx')) {
        return api_error(400, 'unknown');
    }
    if (!limits_take('live', $ip)['allowed']) {
        return api_error(429, 'rate-limited');
    }
    $rpc = api_rpc($rpc);
    $found = $rpc('getSignaturesForAddress', [$id, ['limit' => 10, 'commitment' => 'confirmed']], TTL_LIVE);
    if (($found['error'] ?? null) !== null) {
        return api_rpc_error($found['error']);
    }
    $entries = $found['result'] ?? [];
    if ($after === '') {
        return api_ok_body(['latest' => $entries[0]['signature'] ?? '', 'txs' => []]);
    }
    $new = [];
    foreach ($entries as $entry) {
        if ($entry['signature'] === $after) {
            break;
        }
        $new[] = $entry;
    }
    $latest = $after;
    $raws = [];
    foreach (array_reverse(array_slice($new, 0, LIVE_MAX)) as $entry) {
        $raw = $rpc('getTransaction', [$entry['signature'], ['maxSupportedTransactionVersion' => 1, 'encoding' => 'jsonParsed', 'commitment' => 'confirmed']], TTL_TX);
        if (($raw['error'] ?? null) !== null) {
            break; // listed but not readable yet: the next poll asks again from here
        }
        $raws[$entry['signature']] = $raw;
        $latest = $entry['signature'];
    }
    if ($raws === []) {
        return api_ok_body(['latest' => $latest, 'txs' => []]);
    }

    $moves = [];
    $owners = [];
    foreach ($raws as $signature => $raw) {
        $failed = ($raw['result']['meta']['err'] ?? null) !== null;
        $moves[$signature] = $failed ? [] : wallet_deltas($raw, $id)[0];
        foreach (tx_flows($raw) as $flow) {
            array_push($owners, $flow['from'], $flow['to']);
        }
    }
    $names = api_labels($owners, $sw);
    $known = array_filter(array_merge([SOL_MINT], ...array_map('array_keys', array_values($moves))), fn($m) => $m === SOL_MINT || token_meta((string) $m) !== null);
    $priceMap = api_prices(array_values($known), $prices);
    $txs = [];
    foreach ($raws as $signature => $raw) {
        $txs[] = [
            'signature' => $signature,
            'time' => $raw['result']['blockTime'] ?? null,
            'err' => ($raw['result']['meta']['err'] ?? null) !== null,
            'summary' => history_summary($raw, $id, $names, fn(string $mint) => token_meta($mint)['symbol'] ?? 'tokens'),
            'moves' => array_map(fn($mint, $delta) => [
                'mint' => (string) $mint,
                'token' => token_view((string) $mint),
                'sent' => $delta < 0,
                'amount' => sol_decimal(abs($delta), 9),
                'usd' => api_usd(abs($delta), $priceMap[$mint] ?? null),
            ], array_keys($moves[$signature]), $moves[$signature]),
        ];
    }
    return api_ok_body(['latest' => $latest, 'txs' => $txs]);
}
