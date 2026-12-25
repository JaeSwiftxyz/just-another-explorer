<?php
declare(strict_types=1);

/** Wallet health, since-last-visit times, the daily pick and the learn pages. */

const VOTE_PROGRAM = 'Vote111111111111111111111111111111111111111';

/** Delegates that can still spend, and empty accounts whose deposit the owner could take back. */
function token_health(array $accounts, string $owner): array
{
    $permissions = [];
    $closable = [];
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
            $closable[] = (string) ($entry['pubkey'] ?? '');
            $lamports += (int) ($entry['account']['lamports'] ?? 0);
        }
    }
    return ['permissions' => $permissions, 'empty' => ['count' => count($closable), 'sol' => sol_sol($lamports)], 'closable' => $closable];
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

/**
 * The biggest transfer of the day from Farbeam's $100,000+ feed: it watches exchange wallets and samples a
 * block every 30 seconds, so it is a large, real transfer rather than a guarantee of the day's absolute largest.
 */
function daily_feed(string $date, callable $get): ?array
{
    $best = null;
    $url = 'https://farbeamlabs.com/api/v1/transfers?chain=solana&min_usd=100000&limit=100';
    for ($page = 0; $page < 5; $page++) {
        $data = $get($url);
        if (!is_array($data) || !is_array($data['data'] ?? null)) {
            break;
        }
        $before = null;
        foreach ($data['data'] as $row) {
            $ts = (string) ($row['ts'] ?? '');
            $usd = (float) ($row['usd'] ?? 0);
            if (str_starts_with($ts, $date) && is_string($row['tx'] ?? null) && $row['tx'] !== '' && $usd > ($best['usd'] ?? 0)) {
                $best = ['signature' => $row['tx'], 'amount' => round((float) ($row['amount'] ?? 0), 2), 'symbol' => (string) (($row['token'] ?? '') ?: 'tokens'), 'usd' => round($usd, 2)];
            }
            $before = $data['meta']['next_cursor'] ?? null;
        }
        // the feed is newest first, so once a page reaches yesterday there is nothing more from today
        if ($before === null || end($data['data'])['ts'] < $date) {
            break;
        }
        $url = 'https://farbeamlabs.com/api/v1/transfers?chain=solana&min_usd=100000&limit=100&before=' . (int) $before;
    }
    return $best === null ? null : ['date' => $date] + $best;
}

/** The day's big transfer, or when that feed is down the largest SOL movement in two sampled blocks. Chosen once a day. */
function api_daily(?callable $rpc = null, ?callable $prices = null, ?string $date = null, ?callable $transfers = null): array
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
    // only one visitor fetches it
    $lock = fopen($dir . '/daily.lock', 'c');
    if ($lock === false || !flock($lock, LOCK_EX | LOCK_NB)) {
        return api_error(502, 'offline');
    }
    $transfers ??= fn(string $url) => api_jup_get($url, 300);
    $body = daily_feed($date, $transfers) ?? daily_sample($date, api_rpc($rpc), $prices);
    if ($body === null) {
        flock($lock, LOCK_UN);
        return api_error(502, 'offline');
    }
    file_put_contents($file, json_encode($body));
    flock($lock, LOCK_UN);
    return api_ok_body($body);
}

/** Fallback: the largest SOL gain in two sampled finalized blocks. */
function daily_sample(string $date, callable $rpc, ?callable $prices): ?array
{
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
        return null;
    }
    $sol = sol_sol($best['lamports']);
    $price = api_prices([SOL_MINT], $prices)[SOL_MINT] ?? null;
    return ['date' => $date, 'signature' => $best['signature'], 'amount' => $sol, 'symbol' => 'SOL', 'usd' => api_usd((float) $sol, $price)];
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
