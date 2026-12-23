<?php
declare(strict_types=1);

/**
 * JSON API builders. Each returns ['status' => int, 'body' => array]; the front
 * controller only prints it. Every outside call is injectable for tests.
 */

const TTL_TX = 86400;
const TTL_BLOCK = 86400;
const TTL_ADDRESS = 60;
const TTL_RECENT = 60;
const TTL_TOKEN = 60;
const TTL_NETWORK = 15;
const TTL_VALIDATORS = 300;
const TTL_PRICE = 60;
const TTL_POOL = 3600;
const TTL_CHART = 300;
const SOL_MINT = 'So11111111111111111111111111111111111111112';
const GECKO_API = 'https://api.geckoterminal.com/api/v2';

function token_view(string $mint): array
{
    $meta = token_meta($mint);
    return [
        'known' => $meta !== null,
        'mint' => $mint,
        'symbol' => $meta['symbol'] ?? '',
        'name' => $meta['name'] ?? '',
        'logo' => ($meta['icon'] ?? '') !== '' ? '/explorer/logo/token/' . $mint : null,
    ];
}

function api_error(int $status, string $error, array $extra = []): array
{
    return ['status' => $status, 'body' => array_merge(['ok' => false, 'error' => $error], $extra)];
}

function api_ok_body(array $body): array
{
    return ['status' => 200, 'body' => array_merge(['ok' => true], $body)];
}

function api_rpc(?callable $rpc): callable
{
    return $rpc ?? fn(string $method, array $params, int $ttl) => rpc_call($method, $params, $ttl);
}

function api_gate(string $ip): ?array
{
    return limits_take('lookup', $ip)['allowed'] ? null : api_error(429, 'rate-limited');
}

function api_rpc_error(string $error): array
{
    return $error === 'rate-limited' ? api_error(429, 'rate-limited') : api_error(502, 'offline');
}

function api_jup_get(string $url, int $ttl): ?array
{
    $dir = rpc_cache_dir();
    $file = $dir . '/http-' . sha1($url) . '.json';
    if (is_file($file) && time() - (int) filemtime($file) < $ttl) {
        $hit = json_decode((string) file_get_contents($file), true);
        if (is_array($hit)) {
            return $hit;
        }
    }
    $handle = curl_init($url);
    curl_setopt_array($handle, [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_TIMEOUT => 8,
        CURLOPT_CONNECTTIMEOUT => 5,
        CURLOPT_USERAGENT => USER_AGENT,
    ]);
    $raw = curl_exec($handle);
    if (curl_errno($handle) !== 0 || (int) curl_getinfo($handle, CURLINFO_RESPONSE_CODE) !== 200) {
        return null;
    }
    $decoded = json_decode((string) $raw, true);
    if (!is_array($decoded)) {
        return null;
    }
    if (!is_dir($dir)) {
        mkdir($dir, 0775, true);
    }
    file_put_contents($file, (string) $raw);
    rpc_cache_prune();
    return $decoded;
}

/** Batch USD prices from Jupiter price/v3. Missing prices are null. */
function api_prices(array $mints, ?callable $fetcher = null): array
{
    $mints = array_values(array_unique(array_filter($mints, fn($m) => is_string($m) && $m !== '')));
    $out = array_fill_keys($mints, null);
    $fetcher ??= $GLOBALS['sx_price_fetcher'] ?? null;
    foreach (array_chunk($mints, 50) as $chunk) {
        $url = 'https://lite-api.jup.ag/price/v3?ids=' . implode(',', $chunk);
        $data = $fetcher !== null ? $fetcher($url) : api_jup_get($url, TTL_PRICE);
        foreach ($chunk as $mint) {
            $price = is_array($data) ? ($data[$mint]['usdPrice'] ?? null) : null;
            if (is_numeric($price)) {
                $out[$mint] = (float) $price;
            }
        }
    }
    return $out;
}

function api_usd(float $amount, ?float $price): ?float
{
    return $price === null ? null : round($amount * $price, 2);
}

function tx_names(array $facts, ?callable $sw = null): array
{
    return api_labels(array_merge(
        $facts['accounts'] ?? [],
        $facts['signers'],
        array_column($facts['token_moves'], 'owner'),
        array_column($facts['token_moves'], 'mint')
    ), $sw);
}

/** The writer gets names for addresses instead of the full account list. */
function tx_prompt_facts(array $facts, array $names): array
{
    unset($facts['accounts'], $facts['flows'], $facts['checks'], $facts['gist'], $facts['left_lamports'], $facts['rent_min_lamports'], $facts['signatures_required']);
    return $facts + ['names' => $names];
}

/** Facts for one tx or block: ['facts' => ...], ['skipped' => true] or ['error' => response]. */
function api_facts(string $kind, string $id, callable $rpc): array
{
    if ($kind === 'tx') {
        $raw = $rpc('getTransaction', [$id, ['maxSupportedTransactionVersion' => 1, 'encoding' => 'jsonParsed']], TTL_TX);
    } else {
        $options = ['maxSupportedTransactionVersion' => 0, 'encoding' => 'jsonParsed', 'transactionDetails' => 'signatures'];
        $raw = $rpc('getBlock', [(int) $id, $options], TTL_BLOCK);
    }

    $error = $raw['error'] ?? null;
    if ($error !== null) {
        if ($error === 'not-found') {
            return $kind === 'tx' ? ['error' => api_error(404, 'not-found')] : ['skipped' => true];
        }
        // the public RPC reports a skipped slot as an error, not a null result
        if ($kind === 'block' && stripos($error, 'was skipped') !== false) {
            return ['skipped' => true];
        }
        if ($kind === 'block' && preg_match('/not available|not found/i', $error)) {
            return ['error' => api_error(404, 'not-found')];
        }
        return ['error' => api_rpc_error($error)];
    }

    $facts = $kind === 'tx' ? tx_facts($raw) : block_facts($raw, (int) $id);
    if (($facts['ok'] ?? false) === false) {
        return $kind === 'tx' ? ['error' => api_error(404, 'not-found')] : ['skipped' => true];
    }
    return ['facts' => $facts];
}

function api_sentence(string $kind, string $id, array $facts, string $ip, ?callable $explain, int $timeout, bool $simple = false): array
{
    // explain() only calls the sender on a cache miss, so only a miss costs budget
    $denied = false;
    $send = function (string $prompt, array $config) use ($ip, $explain, &$denied): array {
        if (!limits_take('explain', $ip)['allowed']) {
            $denied = true;
            return ['error' => 'rate-limited'];
        }
        return ($explain ?? 'llm_send')($prompt, $config);
    };
    $out = explain($kind, $id, $facts, $send, ['timeout' => $timeout], $simple);
    if ($denied) {
        $out = ['error' => 'rate-limited'];
    }
    return [
        'text' => (string) ($out['text'] ?? ''),
        'error' => $out['error'] ?? null,
        'cached' => (bool) ($out['cached'] ?? false),
    ];
}

function api_tx(string $id, string $ip, ?callable $rpc = null, ?callable $explain = null, ?callable $prices = null, ?callable $sw = null, ?callable $history = null, ?callable $short = null): array
{
    if ($limited = api_gate($ip)) {
        return $limited;
    }
    if (sol_detect($id)['type'] !== 'tx' || !sol_base58($id)) {
        return api_error(400, 'unknown');
    }
    $found = api_facts('tx', $id, api_rpc($rpc));
    if (isset($found['error'])) {
        return $found['error'];
    }
    $facts = $found['facts'];
    $names = tx_names($facts, $sw);
    $sentence = api_sentence('tx', $id, tx_prompt_facts($facts, $names), $ip, $explain, LLM_INLINE_TIMEOUT_S);
    $facts['names'] = (object) $names;

    foreach ($facts['instructions'] as &$instruction) {
        $path = program_logo($instruction['program_id']);
        $instruction['logo'] = $path === null ? null : '/explorer/' . $path;
    }
    unset($instruction);

    $mints = [SOL_MINT];
    foreach ($facts['token_moves'] as &$move) {
        $move['token'] = token_view($move['mint']);
        $mints[] = $move['mint'];
    }
    unset($move);
    $priceMap = api_prices($mints, $prices);
    $solPrice = $priceMap[SOL_MINT] ?? null;
    foreach ($facts['sol_moves'] as &$move) {
        $move['usd'] = api_usd((float) $move['amount'], $solPrice);
    }
    unset($move);
    foreach ($facts['token_moves'] as &$move) {
        $move['usd'] = api_usd((float) $move['amount'], $priceMap[$move['mint']] ?? null);
    }
    unset($move);
    foreach ($facts['flows'] as &$flow) {
        $flow['token'] = token_view($flow['mint']);
    }
    unset($flow);
    $facts['values'] = tx_values($facts, $priceMap, $history);
    if (array_filter($facts['token_moves'], fn($m) => !$m['token']['known']) !== []) {
        $facts['warnings'][] = ['title' => 'Unverified token', 'detail' => 'A token here is not on Jupiter’s verified list. Anyone can create a token with any name.'];
    }
    // cached for a day, so this costs one call in production and none in tests that fake the rpc
    $rent = rpc_call('getMinimumBalanceForRentExemption', [0], 86400);
    $facts['rent_min_lamports'] = ($rent['error'] ?? null) === null ? (int) $rent['result'] : null;
    $facts['checks'] = tx_checks($facts, $names, $priceMap, $mints);
    unset($facts['prices']);
    // the short line is optional: a failed or missing writer falls back to what the flows say
    $shortLine = $sentence['text'] === '' ? '' : llm_gist('tx', $id, tx_prompt_facts($facts, $names), $short);
    $facts['gist'] = $shortLine !== '' ? $shortLine : gist_fallback($facts, $facts['checks']);
    $facts['checks'] = array_slice($facts['checks'], 0, 8);
    $facts['prices'] = (object) array_filter($priceMap, fn($p) => $p !== null);
    $facts['fee_usd'] = $solPrice === null ? null : round((float) $facts['fee'] * $solPrice, 4);

    return api_ok_body(['id' => $id] + $facts + ['sentence' => $sentence]);
}

function api_address(string $id, string $ip, ?callable $rpc = null, ?callable $prices = null, ?callable $sw = null): array
{
    if ($limited = api_gate($ip)) {
        return $limited;
    }
    if (sol_detect($id)['type'] !== 'address' || !sol_base58($id)) {
        return api_error(400, 'unknown');
    }
    $rpc = api_rpc($rpc);

    $account = $rpc('getAccountInfo', [$id, ['encoding' => 'jsonParsed']], TTL_ADDRESS);
    if (($account['error'] ?? null) !== null) {
        return api_rpc_error($account['error']);
    }
    $accounts = [];
    foreach (['TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA', 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb'] as $program) {
        $tokens = $rpc('getTokenAccountsByOwner', [$id, ['programId' => $program], ['encoding' => 'jsonParsed']], TTL_ADDRESS);
        if (($tokens['error'] ?? null) !== null) {
            return api_rpc_error($tokens['error']);
        }
        $accounts = array_merge($accounts, $tokens['result']['value'] ?? []);
    }

    $facts = wallet_facts($account, ['result' => ['value' => $accounts]], PHP_INT_MAX);
    // only verified tokens are priced, so airdropped spam cannot inflate the total
    $mints = [SOL_MINT];
    foreach ($facts['holdings'] as &$holding) {
        $holding['token'] = token_view($holding['mint']);
        if ($holding['token']['known'] && count($mints) <= 200) {
            $mints[] = $holding['mint'];
        }
    }
    unset($holding);
    $priceMap = api_prices($mints, $prices);
    $facts['sol_usd'] = api_usd((float) $facts['sol'], $priceMap[SOL_MINT] ?? null);
    $sum = 0.0;
    $unpriced = 0;
    foreach ($facts['holdings'] as &$holding) {
        $price = $holding['token']['known'] ? ($priceMap[$holding['mint']] ?? null) : null;
        $holding['usd'] = api_usd((float) $holding['display'], $price);
        $holding['usd'] === null ? $unpriced++ : $sum += $holding['usd'];
    }
    unset($holding);
    usort($facts['holdings'], fn($a, $b) => ($b['usd'] ?? -1) <=> ($a['usd'] ?? -1));
    $facts['holdings'] = array_slice($facts['holdings'], 0, 50);
    $facts['total_usd'] = $facts['sol_usd'] === null ? null : round($facts['sol_usd'] + $sum, 2);
    $facts['unpriced'] = $unpriced;
    $facts['name'] = api_labels([$id], $sw)[$id] ?? '';
    $health = token_health($accounts, $id);
    foreach ($health['permissions'] as &$permission) {
        $permission['token'] = token_view($permission['mint']);
    }
    unset($permission);
    $facts['permissions'] = array_slice($health['permissions'], 0, 20);
    $facts['empty_accounts'] = $health['empty'];

    $signatures = $rpc('getSignaturesForAddress', [$id, ['limit' => 10]], TTL_RECENT);
    $recent = [];
    foreach ((($signatures['error'] ?? null) === null ? $signatures['result'] ?? [] : []) as $entry) {
        $recent[] = [
            'signature' => $entry['signature'] ?? '',
            'slot' => (int) ($entry['slot'] ?? 0),
            'time' => isset($entry['blockTime']) ? (int) $entry['blockTime'] : null,
            'err' => ($entry['err'] ?? null) !== null,
            'memo' => $entry['memo'] ?? null,
        ];
    }

    $isMint = ($account['result']['value']['data']['parsed']['type'] ?? null) === 'mint';

    return api_ok_body(['id' => $id] + $facts + ['is_mint' => $isMint, 'recent' => $recent]);
}

function api_block(string $id, string $ip, ?callable $rpc = null, ?callable $explain = null): array
{
    if ($limited = api_gate($ip)) {
        return $limited;
    }
    if (!ctype_digit($id) || strlen($id) > 12) {
        return api_error(400, 'unknown');
    }
    $found = api_facts('block', $id, api_rpc($rpc));
    if (isset($found['error'])) {
        return $found['error'];
    }
    if (isset($found['skipped'])) {
        return ['status' => 200, 'body' => ['ok' => false, 'reason' => 'skipped']];
    }
    $facts = $found['facts'];
    unset($facts['ok']);
    $sentence = api_sentence('block', $id, $found['facts'], $ip, $explain, LLM_INLINE_TIMEOUT_S);

    return api_ok_body(['id' => $id] + $facts + ['sentence' => $sentence]);
}

/** $jup($mint) returns one Jupiter token item or null. */
function api_token(string $mint, string $ip, ?callable $rpc = null, ?callable $jup = null): array
{
    if ($limited = api_gate($ip)) {
        return $limited;
    }
    if (sol_detect($mint)['type'] !== 'address' || !sol_base58($mint)) {
        return api_error(400, 'unknown');
    }
    $rpc = api_rpc($rpc);

    $supply = $rpc('getTokenSupply', [$mint], TTL_TOKEN);
    $error = $supply['error'] ?? null;
    if ($error !== null) {
        if (in_array($error, ['rate-limited', 'timeout', 'offline', 'malformed', 'forbidden'], true)) {
            return api_rpc_error($error);
        }
        return api_error(404, 'not-found');
    }
    $value = $supply['result']['value'] ?? [];
    $decimals = (int) ($value['decimals'] ?? 0);
    $supplyRaw = (string) ($value['amount'] ?? '0');

    $jup ??= fn(string $m) => api_jup_get('https://lite-api.jup.ag/tokens/v2/search?query=' . rawurlencode($m), 60)[0] ?? null;
    $item = $jup($mint);
    $account = $rpc('getAccountInfo', [$mint, ['encoding' => 'jsonParsed']], TTL_TOKEN);
    $info = $account['result']['value']['data']['parsed']['info'] ?? null;

    return api_ok_body([
        'mint' => $mint,
        'token' => token_view($mint),
        'price_usd' => $item['usdPrice'] ?? null,
        'price_change_24h' => $item['stats24h']['priceChange'] ?? null,
        'mcap' => $item['mcap'] ?? null,
        'fdv' => $item['fdv'] ?? null,
        'holders_count' => $item['holderCount'] ?? null,
        'supply' => $value['uiAmountString'] ?? sol_shift($supplyRaw, $decimals),
        'decimals' => $decimals,
        'safety' => token_safety(is_array($info) ? $info : null, token_meta($mint) !== null, $item),
    ]);
}

/** $price() returns ['usdPrice' => float, 'priceChange24h' => float] or null. */
function api_network(?callable $rpc = null, ?callable $price = null): array
{
    $rpc = api_rpc($rpc);
    $results = [];
    foreach (['getEpochInfo' => [], 'getRecentPerformanceSamples' => [60], 'getSupply' => []] as $method => $params) {
        $out = $rpc($method, $params, TTL_NETWORK);
        if (($out['error'] ?? null) !== null) {
            return api_rpc_error($out['error']);
        }
        $results[$method] = $out['result'];
    }
    $epoch = $results['getEpochInfo'];
    $supply = $results['getSupply']['value'] ?? [];

    $rates = [];
    $seconds = 0;
    $slots = 0;
    foreach ($results['getRecentPerformanceSamples'] as $sample) {
        if (($sample['samplePeriodSecs'] ?? 0) > 0) {
            $rates[] = ($sample['numTransactions'] ?? 0) / $sample['samplePeriodSecs'];
            $seconds += $sample['samplePeriodSecs'];
            $slots += $sample['numSlots'] ?? 0;
        }
    }
    $left = max(0, ($epoch['slotsInEpoch'] ?? 0) - ($epoch['slotIndex'] ?? 0));

    $price ??= function (): ?array {
        $mint = 'So11111111111111111111111111111111111111112';
        return api_jup_get('https://lite-api.jup.ag/price/v3?ids=' . $mint, 60)[$mint] ?? null;
    };
    $sol = $price();

    return api_ok_body([
        'slot' => (int) ($epoch['absoluteSlot'] ?? 0),
        'epoch' => (int) ($epoch['epoch'] ?? 0),
        'epoch_progress' => round(($epoch['slotIndex'] ?? 0) / max(1, $epoch['slotsInEpoch'] ?? 0) * 100, 2),
        'tps' => $rates === [] ? null : (int) round(array_sum(array_slice($rates, 0, 4)) / count(array_slice($rates, 0, 4))),
        // oldest first, one point per sample
        'tps_history' => array_map(fn($r) => (int) round($r), array_reverse($rates)),
        'epoch_ends_in' => $slots > 0 ? (int) round($left * $seconds / $slots) : null,
        // getSupply reports lamports without a decimals field
        'supply' => $supply['uiAmountString'] ?? sol_shift((string) ($supply['total'] ?? 0), (int) ($supply['decimals'] ?? 9)),
        'sol_price' => $sol['usdPrice'] ?? null,
        'sol_change_24h' => $sol['priceChange24h'] ?? null,
    ]);
}

function api_validators(?callable $rpc = null, ?callable $sw = null): array
{
    $out = api_rpc($rpc)('getVoteAccounts', [['keepUnstakedDelinquents' => false]], TTL_VALIDATORS);
    if (($out['error'] ?? null) !== null) {
        return api_rpc_error($out['error']);
    }

    $all = [];
    foreach (['current' => false, 'delinquent' => true] as $group => $delinquent) {
        foreach (($out['result'][$group] ?? []) as $vote) {
            $all[] = $vote + ['delinquent' => $delinquent];
        }
    }
    $total = (int) array_sum(array_column($all, 'activatedStake'));
    usort($all, fn($a, $b) => ($b['activatedStake'] ?? 0) <=> ($a['activatedStake'] ?? 0));

    $index = $sw !== null ? $sw() : validators_index();
    $validators = [];
    foreach ($all as $vote) {
        $stake = (int) ($vote['activatedStake'] ?? 0);
        $voteKey = (string) ($vote['votePubkey'] ?? '');
        $meta = $index[$voteKey] ?? null;
        $validators[] = [
            'vote' => $voteKey,
            'stake_sol' => sol_sol($stake),
            'share_pct' => $total > 0 ? round($stake / $total * 100, 2) : 0.0,
            'commission' => (int) ($vote['commission'] ?? 0),
            'delinquent' => $vote['delinquent'],
            'name' => (string) ($meta['name'] ?? ''),
            'logo' => ($meta['image'] ?? '') !== '' ? '/explorer/logo/validator/' . rawurlencode($voteKey) : null,
            'website' => (string) ($meta['website'] ?? ''),
            'city' => (string) ($meta['city'] ?? ''),
            'country' => (string) ($meta['country'] ?? ''),
            'uptime' => $meta['uptime'] ?? null,
            'skip_rate' => $meta['skip_rate'] ?? null,
            'version' => (string) ($meta['version'] ?? ''),
            'client' => (string) ($meta['client'] ?? ''),
            'jito' => (bool) ($meta['jito'] ?? false),
            'lat' => $meta['lat'] ?? null,
            'lon' => $meta['lon'] ?? null,
        ];
    }

    // the fewest validators holding over a third of stake can stop the chain
    $halt = null;
    $held = 0;
    foreach ($all as $i => $vote) {
        $held += (int) ($vote['activatedStake'] ?? 0);
        if ($total > 0 && $held * 3 > $total) {
            $halt = $i + 1;
            break;
        }
    }

    return api_ok_body(['total_stake' => sol_sol($total), 'total' => count($all), 'halt_count' => $halt, 'validators' => $validators]);
}

/** The newest produced blocks, for the homepage ticker. */
function api_blocks(?callable $rpc = null): array
{
    $rpc = api_rpc($rpc);
    $tip = $rpc('getSlot', [['commitment' => 'confirmed']], 4);
    if (($tip['error'] ?? null) !== null) {
        return api_rpc_error($tip['error']);
    }
    $blocks = [];
    $options = ['commitment' => 'confirmed', 'transactionDetails' => 'signatures', 'rewards' => false, 'maxSupportedTransactionVersion' => 1];
    for ($slot = (int) $tip['result']; $slot > (int) $tip['result'] - 6 && count($blocks) < 3; $slot--) {
        $raw = $rpc('getBlock', [$slot, $options], TTL_BLOCK);
        if (($raw['error'] ?? null) === null && is_array($raw['result'] ?? null)) {
            $blocks[] = ['slot' => $slot, 'tx_count' => count($raw['result']['signatures'] ?? []), 'time' => $raw['result']['blockTime'] ?? null];
        }
    }
    return $blocks === [] ? api_error(502, 'offline') : api_ok_body(['blocks' => $blocks]);
}

/** The retry button: same answer shape as the old POST api/explain. */
function api_explain(array $payload, string $ip, ?callable $rpc = null, ?callable $explain = null): array
{
    $kind = $payload['kind'] ?? null;
    $id = $payload['id'] ?? null;
    if (!in_array($kind, ['tx', 'block'], true) || !is_string($id) || $id === '' || sol_detect($id)['type'] !== $kind || trim($id) !== $id) {
        return api_error(400, 'bad-request');
    }
    if ($limited = api_gate($ip)) {
        return $limited;
    }
    $found = api_facts($kind, $id, api_rpc($rpc));
    if (isset($found['error'])) {
        return $found['error'];
    }
    if (isset($found['skipped'])) {
        return api_error(404, 'not-found');
    }
    $promptFacts = $kind === 'tx' ? tx_prompt_facts($found['facts'], tx_names($found['facts'])) : $found['facts'];
    $sentence = api_sentence($kind, $id, $promptFacts, $ip, $explain, LLM_TIMEOUT_S, ($payload['simple'] ?? false) === true);
    if ($sentence['error'] === 'rate-limited') {
        return api_error(429, 'rate-limited');
    }
    return ['status' => 200, 'body' => ['text' => $sentence['text'], 'cached' => $sentence['cached'], 'error' => $sentence['error']]];
}

function api_validator(string $vote, ?callable $rpc = null, ?callable $sw = null): array
{
    if (sol_detect($vote)['type'] !== 'address' || !sol_base58($vote)) {
        return api_error(400, 'unknown');
    }
    $index = $sw !== null ? $sw() : validators_index();
    $meta = $index[$vote] ?? null;

    $out = api_rpc($rpc)('getVoteAccounts', [['keepUnstakedDelinquents' => false]], TTL_VALIDATORS);
    if (($out['error'] ?? null) !== null) {
        return api_rpc_error($out['error']);
    }
    $found = null;
    $total = 0;
    foreach (['current' => false, 'delinquent' => true] as $group => $delinquent) {
        foreach (($out['result'][$group] ?? []) as $entry) {
            $stake = (int) ($entry['activatedStake'] ?? 0);
            $total += $stake;
            if (($entry['votePubkey'] ?? '') === $vote) {
                $found = ['entry' => $entry, 'delinquent' => $delinquent, 'stake' => $stake];
            }
        }
    }
    if ($found === null && $meta === null) {
        return api_error(404, 'not-found');
    }
    $stake = $found['stake'] ?? 0;
    return api_ok_body([
        'vote' => $vote,
        'name' => (string) ($meta['name'] ?? ''),
        'logo' => ($meta['image'] ?? '') !== '' ? '/explorer/logo/validator/' . rawurlencode($vote) : null,
        'website' => (string) ($meta['website'] ?? ''),
        'city' => (string) ($meta['city'] ?? ''),
        'country' => (string) ($meta['country'] ?? ''),
        'stake_sol' => sol_sol($stake),
        'share_pct' => $total > 0 ? round($stake / $total * 100, 2) : 0.0,
        'commission' => (int) ($found['entry']['commission'] ?? 0),
        'delinquent' => $found['delinquent'] ?? false,
        'uptime' => $meta['uptime'] ?? null,
        'skip_rate' => $meta['skip_rate'] ?? null,
        'version' => (string) ($meta['version'] ?? ''),
        'client' => (string) ($meta['client'] ?? ''),
        'jito' => (bool) ($meta['jito'] ?? false),
        'rank' => $meta['rank'] ?? null,
    ]);
}

function api_search(string $q, ?callable $index = null): array
{
    $q = trim($q);
    if (strlen($q) < 2) {
        return api_ok_body(['tokens' => []]);
    }
    $tokens = $index !== null ? $index() : meta_fetch_index();
    $needle = strtolower($q);
    $hits = [];
    foreach ($tokens as $mint => $meta) {
        $symbol = (string) ($meta['symbol'] ?? '');
        $name = (string) ($meta['name'] ?? '');
        if ($mint === $q || stripos($symbol, $q) !== false || stripos($name, $q) !== false) {
            $hits[] = [
                'mint' => (string) $mint,
                'symbol' => $symbol,
                'name' => $name,
                'logo' => ((string) ($meta['icon'] ?? '')) !== '' ? '/explorer/logo/token/' . $mint : null,
            ];
            if (count($hits) >= 8) {
                break;
            }
        }
    }
    return api_ok_body(['tokens' => $hits]);
}

/** Pool candles only go back as far as the pool, so long ranges use CoinGecko's price history. */
function api_long_chart(string $mint, string $range, callable $http): array
{
    $days = $range === '30d' ? 30 : 365;
    $data = $http('https://api.coingecko.com/api/v3/coins/solana/contract/' . rawurlencode($mint) . '/market_chart?vs_currency=usd&days=' . $days, 3600);
    if (!is_array($data)) {
        return api_error(502, 'offline');
    }
    $points = [];
    foreach (($data['prices'] ?? []) as [$ms, $price]) {
        $price = (float) $price;
        $points[] = ['t' => intdiv((int) $ms, 1000), 'o' => $price, 'h' => $price, 'l' => $price, 'c' => $price];
    }
    usort($points, fn($a, $b) => $a['t'] <=> $b['t']);
    return api_ok_body(['mint' => $mint, 'range' => $range, 'points' => $points]);
}

function api_token_chart(string $mint, string $range = '24h', ?callable $http = null): array
{
    if (!in_array($range, ['24h', '7d', '30d', '1y'], true)) {
        return api_error(400, 'unknown');
    }
    if (sol_detect($mint)['type'] !== 'address' || !sol_base58($mint)) {
        return api_error(400, 'unknown');
    }
    $http = $http ?? fn(string $url, int $ttl) => api_jup_get($url, $ttl);
    if ($range === '30d' || $range === '1y') {
        return api_long_chart($mint, $range, $http);
    }
    $pools = $http(GECKO_API . '/networks/solana/tokens/' . rawurlencode($mint) . '/pools', TTL_POOL);
    if (!is_array($pools)) {
        return api_error(502, 'offline');
    }
    $best = null;
    $bestLiquidity = -1.0;
    foreach (($pools['data'] ?? []) as $pool) {
        $liquidity = (float) ($pool['attributes']['reserve_in_usd'] ?? 0);
        $address = (string) ($pool['attributes']['address'] ?? '');
        if ($address === '' && isset($pool['id'])) {
            $address = preg_replace('/^solana_/', '', (string) $pool['id']);
        }
        if ($address !== '' && $liquidity > $bestLiquidity) {
            $bestLiquidity = $liquidity;
            $best = $address;
        }
    }
    if ($best === null) {
        return api_error(404, 'not-found');
    }
    $path = $range === '24h' ? '/ohlcv/hour?aggregate=1&limit=24' : '/ohlcv/day?aggregate=1&limit=7';
    $ohlcv = $http(GECKO_API . '/networks/solana/pools/' . rawurlencode($best) . $path, TTL_CHART);
    if (!is_array($ohlcv)) {
        return api_error(502, 'offline');
    }
    $points = [];
    foreach (($ohlcv['data']['attributes']['ohlcv_list'] ?? []) as $row) {
        if (is_array($row) && count($row) >= 5) {
            $points[] = ['t' => (int) $row[0], 'o' => (float) $row[1], 'h' => (float) $row[2], 'l' => (float) $row[3], 'c' => (float) $row[4]];
        }
    }
    usort($points, fn($a, $b) => $a['t'] <=> $b['t']);
    return api_ok_body(['mint' => $mint, 'range' => $range, 'points' => $points]);
}
