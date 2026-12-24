<?php
declare(strict_types=1);

/**
 * Token swaps behind our own API. Quotes and the prepared transaction come from a public DEX aggregator;
 * the browser only ever talks to /api/swap*, and nothing the provider brands comes back in our answers.
 */

const SWAP_API = 'https://lite-api.jup.ag/swap/v1/';
const SWAP_QUOTE_TTL = 150;
// a typical routed swap uses a few hundred thousand compute units; used only for the estimate
const SWAP_CU_ESTIMATE = 300000;

function jup_post(string $url, array $payload): ?array
{
    $handle = curl_init($url);
    curl_setopt_array($handle, [
        CURLOPT_POST => true,
        CURLOPT_HTTPHEADER => ['content-type: application/json'],
        CURLOPT_POSTFIELDS => json_encode($payload),
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_TIMEOUT => 25,
        CURLOPT_CONNECTTIMEOUT => 6,
        CURLOPT_USERAGENT => USER_AGENT,
    ]);
    $raw = curl_exec($handle);
    if (curl_errno($handle) !== 0 || (int) curl_getinfo($handle, CURLINFO_RESPONSE_CODE) !== 200) {
        return null;
    }
    $decoded = json_decode((string) $raw, true);
    return is_array($decoded) ? $decoded : null;
}

function swap_address(mixed $value): bool
{
    return is_string($value) && sol_detect($value)['type'] === 'address' && sol_base58($value);
}

function swap_quote_file(string $id): string
{
    return rpc_cache_dir() . '/swapq-' . $id . '.json';
}

/** A quote for swapping `amount` raw units of one token for another. */
function api_swap_quote(array $q, string $ip, ?callable $get = null): array
{
    $in = $q['inputMint'] ?? '';
    $out = $q['outputMint'] ?? '';
    $amount = (string) ($q['amount'] ?? '');
    $bps = (string) ($q['slippageBps'] ?? '50');
    if (!swap_address($in) || !swap_address($out) || $in === $out || !preg_match('/^[1-9]\d{0,17}$/', $amount)) {
        return api_error(400, 'bad-request');
    }
    if (!preg_match('/^\d{1,4}$/', $bps) || (int) $bps < 1 || (int) $bps > 1000) {
        return api_error(400, 'bad-request');
    }
    if (!limits_take('swap', $ip)['allowed']) {
        return api_error(429, 'rate-limited');
    }
    $url = SWAP_API . 'quote?' . http_build_query(['inputMint' => $in, 'outputMint' => $out, 'amount' => $amount, 'slippageBps' => (int) $bps, 'restrictIntermediateTokens' => 'true']);
    $get ??= fn(string $u, int $ttl) => api_jup_get($u, $ttl);
    $raw = $get($url, 3);
    if (!is_array($raw) || !isset($raw['outAmount'], $raw['inAmount'])) {
        return api_error(502, 'offline');
    }
    $id = substr(sha1((string) json_encode($raw)), 0, 32);
    if (!is_dir(rpc_cache_dir())) {
        mkdir(rpc_cache_dir(), 0775, true);
    }
    file_put_contents(swap_quote_file($id), json_encode(['quote' => $raw, 'at' => time()]));
    $routes = [];
    foreach (array_slice($raw['routePlan'] ?? [], 0, 4) as $leg) {
        $label = (string) ($leg['swapInfo']['label'] ?? '');
        // the provider routes some orders through itself; show that as a neutral label
        if ($label === '' || preg_match('/jup/i', $label)) {
            $label = 'Aggregator';
        }
        $routes[] = ['label' => $label, 'percent' => round((float) ($leg['percent'] ?? 0), 1)];
    }
    return api_ok_body([
        'quoteId' => $id,
        'inputMint' => $in,
        'outputMint' => $out,
        'inAmount' => (string) $raw['inAmount'],
        'outAmount' => (string) $raw['outAmount'],
        'minOut' => (string) ($raw['otherAmountThreshold'] ?? $raw['outAmount']),
        'slippageBps' => (int) ($raw['slippageBps'] ?? $bps),
        'priceImpactPct' => (float) ($raw['priceImpactPct'] ?? 0),
        'routes' => $routes,
    ]);
}

/** Turns a saved quote into a transaction the user's wallet can sign. The server never sees a private key. */
function api_swap(array $p, string $ip, ?callable $post = null): array
{
    $quoteId = $p['quoteId'] ?? '';
    $user = $p['userPublicKey'] ?? '';
    if (!is_string($quoteId) || !preg_match('/^[a-f0-9]{32}$/', $quoteId) || !swap_address($user)) {
        return api_error(400, 'bad-request');
    }
    if (!limits_take('swap', $ip)['allowed']) {
        return api_error(429, 'rate-limited');
    }
    $file = swap_quote_file($quoteId);
    $saved = is_file($file) ? json_decode((string) file_get_contents($file), true) : null;
    if (!is_array($saved) || !isset($saved['quote']) || time() - (int) ($saved['at'] ?? 0) > SWAP_QUOTE_TTL) {
        return api_error(404, 'quote-expired');
    }
    $post ??= 'jup_post';
    $res = $post(SWAP_API . 'swap', [
        'quoteResponse' => $saved['quote'],
        'userPublicKey' => $user,
        'wrapAndUnwrapSol' => true,
        'dynamicComputeUnitLimit' => true,
    ]);
    if (!is_array($res) || !is_string($res['swapTransaction'] ?? null) || $res['swapTransaction'] === '') {
        return api_error(502, 'offline');
    }
    return api_ok_body([
        'transaction' => $res['swapTransaction'],
        'lastValidBlockHeight' => (int) ($res['lastValidBlockHeight'] ?? 0),
        'outAmount' => (string) ($saved['quote']['outAmount'] ?? ''),
        'minOut' => (string) ($saved['quote']['otherAmountThreshold'] ?? $saved['quote']['outAmount'] ?? ''),
    ]);
}

/** What the network fee would roughly be right now: base fee plus the current medium-priority fee for a typical swap. */
function api_swap_fee(string $ip, array $q = [], ?callable $rpc = null, ?callable $prices = null): array
{
    if (!limits_take('swap', $ip)['allowed']) {
        return api_error(429, 'rate-limited');
    }
    $keys = [SOL_MINT];
    foreach (['inputMint', 'outputMint'] as $f) {
        if (swap_address($q[$f] ?? '')) {
            $keys[] = (string) $q[$f];
        }
    }
    $out = api_rpc($rpc)('getPriorityFeeEstimate', [['accountKeys' => array_values(array_unique($keys)), 'options' => ['priorityLevel' => 'Medium', 'includeAllPriorityFeeLevels' => true]]], 15);
    $levels = $out['result']['priorityFeeLevels'] ?? null;
    if (($out['error'] ?? null) !== null || !is_array($levels)) {
        return api_error(502, 'offline');
    }
    $lamports = [];
    foreach (['low', 'medium', 'high'] as $tier) {
        $lamports[$tier] = 5000 + (int) ceil(max(0.0, (float) ($levels[$tier] ?? 0)) * SWAP_CU_ESTIMATE / 1e6);
    }
    $sol = api_prices([SOL_MINT], $prices)[SOL_MINT] ?? null;
    $usd = array_map(fn($l) => api_usd($l / 1e9, $sol), $lamports);
    return api_ok_body(['cu' => SWAP_CU_ESTIMATE, 'lamports' => $lamports, 'usd' => $usd]);
}
