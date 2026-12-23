<?php
declare(strict_types=1);

/** Wallet health, since-last-visit times, the daily pick and the learn pages. */

const VOTE_PROGRAM = 'Vote111111111111111111111111111111111111111';

/** Delegates that can still spend, and empty accounts whose deposit the owner could take back. */
function token_health(array $accounts, string $owner): array
{
    $permissions = [];
    $count = 0;
    $lamports = 0;
    foreach ($accounts as $entry) {
        $info = $entry['account']['data']['parsed']['info'] ?? [];
        $amount = (string) ($info['tokenAmount']['amount'] ?? '');
        $allowed = (string) ($info['delegatedAmount']['amount'] ?? '0');
        if (($info['delegate'] ?? '') !== '' && $allowed !== '0') {
            $permissions[] = [
                'account' => (string) ($entry['pubkey'] ?? ''),
                'mint' => (string) ($info['mint'] ?? ''),
                'delegate' => (string) $info['delegate'],
                'amount' => sol_shift($allowed, (int) ($info['delegatedAmount']['decimals'] ?? 0)),
            ];
        }
        // frozen accounts, another close authority or withheld fees all stop the owner closing it
        $withheld = array_filter($info['extensions'] ?? [], fn($x) => (int) ($x['state']['withheldAmount'] ?? 0) > 0);
        if ($amount === '0' && ($info['state'] ?? '') !== 'frozen' && ($info['closeAuthority'] ?? $owner) === $owner && $withheld === []) {
            $count++;
            $lamports += (int) ($entry['account']['lamports'] ?? 0);
        }
    }
    return ['permissions' => $permissions, 'empty' => ['count' => $count, 'sol' => sol_sol($lamports)]];
}

function api_latest(string $id, string $ip, ?callable $rpc = null): array
{
    if ($limited = api_gate($ip)) {
        return $limited;
    }
    if (sol_detect($id)['type'] !== 'address' || !sol_base58($id)) {
        return api_error(400, 'unknown');
    }
    $out = api_rpc($rpc)('getSignaturesForAddress', [$id, ['limit' => 25]], TTL_RECENT);
    if (($out['error'] ?? null) !== null) {
        return api_rpc_error($out['error']);
    }
    return api_ok_body(['times' => array_map(fn($e) => (int) ($e['blockTime'] ?? 0), $out['result'] ?? [])]);
}

/** The largest SOL movement in two sampled blocks, chosen once a day. */
function api_daily(?callable $rpc = null, ?callable $prices = null, ?string $date = null): array
{
    $date ??= gmdate('Y-m-d');
    $dir = rpc_cache_dir();
    $file = $dir . '/daily-' . $date . '.json';
    $saved = is_file($file) ? json_decode((string) file_get_contents($file), true) : null;
    if (is_array($saved)) {
        return api_ok_body($saved);
    }
    if (!is_dir($dir)) {
        mkdir($dir, 0775, true);
    }
    // full blocks are megabytes, so only one visitor fetches them
    $lock = fopen($dir . '/daily.lock', 'c');
    if ($lock === false || !flock($lock, LOCK_EX | LOCK_NB)) {
        return api_error(502, 'offline');
    }
    $rpc = api_rpc($rpc);
    $tip = $rpc('getSlot', [['commitment' => 'finalized']], 4);
    $best = null;
    $options = ['commitment' => 'finalized', 'transactionDetails' => 'accounts', 'rewards' => false, 'maxSupportedTransactionVersion' => 1];
    $blocks = 0;
    for ($slot = (int) ($tip['result'] ?? 0); $slot > (int) ($tip['result'] ?? 0) - 6 && $slot > 0 && $blocks < 2; $slot--) {
        $raw = $rpc('getBlock', [$slot, $options], 0);
        if (($raw['error'] ?? null) !== null || !is_array($raw['result'] ?? null)) {
            continue;
        }
        $blocks++;
        foreach ($raw['result']['transactions'] ?? [] as $tx) {
            $keys = array_map(fn($k) => is_array($k) ? (string) ($k['pubkey'] ?? '') : (string) $k, $tx['transaction']['accountKeys'] ?? []);
            if (($tx['meta']['err'] ?? null) !== null || in_array(VOTE_PROGRAM, $keys, true)) {
                continue;
            }
            foreach ($tx['meta']['postBalances'] ?? [] as $i => $post) {
                $gain = (int) $post - (int) ($tx['meta']['preBalances'][$i] ?? 0);
                if ($gain > ($best['lamports'] ?? 0)) {
                    $best = ['lamports' => $gain, 'signature' => (string) ($tx['transaction']['signatures'][0] ?? '')];
                }
            }
        }
    }
    if ($best === null) {
        flock($lock, LOCK_UN);
        return api_error(502, 'offline');
    }
    $sol = sol_sol($best['lamports']);
    $price = api_prices([SOL_MINT], $prices)[SOL_MINT] ?? null;
    $body = ['date' => $date, 'signature' => $best['signature'], 'sol' => $sol, 'usd' => api_usd((float) $sol, $price)];
    file_put_contents($file, json_encode($body));
    flock($lock, LOCK_UN);
    return api_ok_body($body);
}

/** @return list<array{category:string,slug:string,blurb:string,articles:list<array>}> the learn library, shared with the page */
function learn_categories(): array
{
    return (array) json_decode((string) file_get_contents(__DIR__ . '/learn.json'), true);
}

/** @return array<string,array{title:string,summary:string,sections:list<array>}> every article by slug, whatever its category */
function learn_articles(): array
{
    $out = [];
    foreach (learn_categories() as $category) {
        foreach ($category['articles'] ?? [] as $article) {
            $out[$article['slug']] = $article;
        }
    }
    return $out;
}
