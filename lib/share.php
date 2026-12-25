<?php
declare(strict_types=1);

/**
 * Share previews: per-route meta tags for crawlers and 1200x630 PNG cards
 * kept in the normal cache directory (cards.php draws them). No LLM calls here.
 */

const OG_WIDTH = 1200;
const OG_HEIGHT = 630;
const OG_FALLBACK_TTL = 3600;

function og_clean(string $text): string
{
    $text = preg_replace('/[\x{1F000}-\x{1FAFF}\x{2600}-\x{27BF}\x{FE0F}\x{200D}]/u', '', $text) ?? $text;
    return trim(preg_replace('/\s+/u', ' ', $text) ?? $text);
}

function og_default_card(string $label = 'Solana explorer'): array
{
    return [
        'label' => $label,
        'title' => 'Explore Solana.',
        'subtitle' => 'Transactions, wallets, tokens, blocks and the network, with plain-English explanations.',
        'share' => 'Just Another Explorer — Solana explorer.',
    ];
}

/** @return array{label:string,title:string,subtitle:string,share:string} */
function og_card_data(string $kind, string $id): array
{
    if ($kind === 'tx' && sol_detect($id)['type'] === 'tx') {
        $found = api_facts('tx', $id, api_rpc(null));
        if (!isset($found['facts'])) {
            return og_default_card('Transaction');
        }
        $facts = $found['facts'];
        $cached = rpc_cache_dir() . '/explain-tx-' . sha1($id) . '.json';
        $sentence = '';
        if (is_file($cached)) {
            $saved = json_decode((string) file_get_contents($cached), true);
            $sentence = is_array($saved) ? trim((string) ($saved['text'] ?? '')) : '';
        }
        $title = $sentence !== '' ? $sentence : 'Transaction ' . sol_short($id);
        $moves = count($facts['token_moves']);
        $subtitle = ($facts['success'] ? 'Confirmed' : 'Failed') . ' · ' . $facts['fee'] . ' SOL fee'
            . ($moves > 0 ? ' · ' . $moves . ' token movement' . ($moves === 1 ? '' : 's') : '');
        return ['label' => 'Transaction', 'title' => og_clean($title), 'subtitle' => og_clean($subtitle), 'share' => og_clean('Transaction ' . sol_short($id) . ' — ' . $subtitle)];
    }

    if ($kind === 'address' && sol_detect($id)['type'] === 'address') {
        $rpc = api_rpc(null);
        $account = $rpc('getAccountInfo', [$id, ['encoding' => 'jsonParsed']], 3600);
        if (($account['error'] ?? null) !== null) {
            return og_default_card('Wallet');
        }
        $tokens = [];
        foreach (['TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA', 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb'] as $program) {
            $part = $rpc('getTokenAccountsByOwner', [$id, ['programId' => $program], ['encoding' => 'jsonParsed']], 3600);
            if (($part['error'] ?? null) === null) {
                $tokens = array_merge($tokens, $part['result']['value'] ?? []);
            }
        }
        $facts = wallet_facts($account, ['result' => ['value' => $tokens]]);
        $label = ($account['result']['value']['executable'] ?? false) ? 'Program' : 'Wallet';
        $subtitle = $facts['sol'] . ' SOL · ' . $facts['holding_count'] . ' token holding' . ($facts['holding_count'] === 1 ? '' : 's');
        return ['label' => $label, 'title' => og_clean($label . ' ' . sol_short($id)), 'subtitle' => og_clean($subtitle), 'share' => og_clean($label . ' ' . sol_short($id) . ' — ' . $subtitle)];
    }

    if ($kind === 'token' && sol_detect($id)['type'] === 'address') {
        $view = token_view($id);
        $title = $view['known'] && $view['name'] !== '' ? token_title($view) : 'Token ' . sol_short($id);
        $supply = api_rpc(null)('getTokenSupply', [$id], TTL_TOKEN);
        $parts = [];
        $item = api_jup_get('https://lite-api.jup.ag/tokens/v2/search?query=' . rawurlencode($id), 60)[0] ?? null;
        if (is_array($item) && isset($item['usdPrice']) && is_numeric($item['usdPrice'])) {
            $parts[] = 'Price ' . card_usd((float) $item['usdPrice']);
        }
        if (is_array($item) && isset($item['mcap']) && is_numeric($item['mcap'])) {
            $parts[] = 'Market cap ' . card_usd((float) $item['mcap']);
        }
        if (($supply['error'] ?? null) === null && (float) ($supply['result']['value']['uiAmountString'] ?? 0) > 0) {
            $parts[] = 'Supply ' . card_number((float) $supply['result']['value']['uiAmountString']);
        }
        if ($parts === []) {
            $parts[] = 'Solana token · ' . sol_short($id);
        }
        $subtitle = implode(' · ', $parts);
        return ['label' => 'Token', 'title' => og_clean($title), 'subtitle' => og_clean($subtitle), 'share' => og_clean($title . ' — ' . $subtitle)];
    }

    if ($kind === 'validator' && sol_detect($id)['type'] === 'address') {
        $meta = validator_meta($id);
        $out = api_rpc(null)('getVoteAccounts', [['keepUnstakedDelinquents' => false]], TTL_VALIDATORS);
        $entry = null;
        if (($out['error'] ?? null) === null) {
            foreach (['current', 'delinquent'] as $group) {
                foreach (($out['result'][$group] ?? []) as $vote) {
                    if (($vote['votePubkey'] ?? '') === $id) {
                        $entry = $vote;
                    }
                }
            }
        }
        $name = (string) ($meta['name'] ?? '');
        $title = $name !== '' ? $name : 'Validator ' . sol_short($id);
        $parts = [];
        if ($entry !== null) {
            $parts[] = number_format((int) $entry['activatedStake'] / 1e9, 0) . ' SOL staked';
            $parts[] = (int) $entry['commission'] . '% commission';
        } else {
            $parts[] = 'Solana validator';
        }
        $subtitle = implode(' · ', $parts);
        return ['label' => 'Validator', 'title' => og_clean($title), 'subtitle' => og_clean($subtitle), 'share' => og_clean($title . ' — ' . $subtitle)];
    }

    if ($kind === 'page') {
        $path = '/' . str_replace('.', '/', $id);
        $page = seo_pages()[$path] ?? null;
        $guide = learn_articles()[substr($path, 7)] ?? null;
        return $page !== null ? ['label' => 'Tool', 'title' => $page['heading'], 'subtitle' => $page['description'], 'share' => $page['title']]
            : ($guide !== null ? ['label' => 'Learn', 'title' => $guide['title'], 'subtitle' => $guide['summary'], 'share' => $guide['title']] : og_default_card());
    }

    if ($kind === 'block' && ctype_digit($id)) {
        $found = api_facts('block', $id, api_rpc(null));
        if (!isset($found['facts'])) {
            return og_default_card('Block');
        }
        $facts = $found['facts'];
        $when = isset($facts['time']) && $facts['time'] ? gmdate('Y-m-d H:i', (int) $facts['time']) . ' UTC' : '';
        $subtitle = $facts['tx_count'] . ' transaction' . ($facts['tx_count'] === 1 ? '' : 's') . ($when !== '' ? ' · ' . $when : '');
        return ['label' => 'Block', 'title' => 'Block #' . $id, 'subtitle' => $subtitle, 'share' => og_clean('Block #' . $id . ' — ' . $subtitle)];
    }

    return og_default_card();
}

/** "USDC (USD Coin)", or just "Bonk" when the name and the symbol are the same word. */
function token_title(array $view): string
{
    return strcasecmp($view['symbol'], $view['name']) === 0 ? $view['name'] : "{$view['symbol']} ({$view['name']})";
}

/** @return array{type:string,body:string,max_age:int} */
function og_image(string $kind, string $id): array
{
    $kind = in_array($kind, ['home', 'tx', 'address', 'token', 'validator', 'block', 'page'], true) ? $kind : 'home';
    $drawn = __DIR__ . '/../assets/share/' . basename($id) . '.png';
    if ($kind === 'page' && is_file($drawn)) {
        return ['type' => 'image/png', 'body' => (string) file_get_contents($drawn), 'max_age' => 86400];
    }
    $key = $kind === 'home' ? 'home' : $kind . '-' . sha1($id);
    $ttl = $kind === 'address' ? OG_FALLBACK_TTL : 86400;
    $dir = rpc_cache_dir();
    $file = $dir . '/og-' . $key . '.png';
    if (is_file($file) && time() - (int) filemtime($file) < $ttl) {
        return ['type' => 'image/png', 'body' => (string) file_get_contents($file), 'max_age' => $ttl];
    }
    $card = $kind === 'home' ? og_default_card() : og_card_data($kind, $id);
    $bytes = card_draw(card_for($kind, $id, $card))->png();
    if (!is_dir($dir)) {
        @mkdir($dir, 0775, true);
    }
    $tmp = @tempnam($dir, '.og-');
    if ($tmp !== false && @file_put_contents($tmp, $bytes) !== false) {
        @rename($tmp, $file);
    }
    return ['type' => 'image/png', 'body' => $bytes, 'max_age' => $ttl];
}

/** Meta tags for the SPA shell so crawlers and chats get a real preview. */
function og_meta_tags(array $route, array $server): string
{
    $type = (string) ($route['type'] ?? 'unknown');
    $id = (string) ($route['id'] ?? '');
    $kind = in_array($type, ['tx', 'address', 'token', 'validator', 'block'], true) ? $type : 'home';
    $path = seo_path((string) ($server['REQUEST_URI'] ?? '/'));
    $key = seo_key(['type' => $type], $path);
    $guide = $type === 'learn' ? learn_articles()[$id] ?? null : null;
    $end = ' | ' . SEO_NAME;
    if ($kind !== 'home') {
        $card = og_card_data($kind, $id);
        [$title, $desc] = [$card['share'] . $end, $card['title'] . '. ' . $card['subtitle'] . '.'];
        if ($kind === 'token' && token_meta($id) !== null) {
            // a price in the title would be out of date in every search result
            $view = token_view($id);
            [$title, $desc] = [token_title($view) . " Price, Chart and Safety Check$end", "{$view['name']} on Solana: live price, chart, market cap, biggest holders and safety checks, explained in plain English."];
        }
        if ($kind === 'validator' && seo_listed($route, $path)) {
            [$title, $desc] = ["{$card['title']}: Solana Validator Stake and Commission$end", "{$card['title']} is a Solana validator. {$card['subtitle']}. See its uptime, software, location and share of the network."];
        }
    } elseif ($guide !== null) {
        [$title, $desc] = [$guide['title'] . $end, $guide['summary'] . ' A short guide in plain English.'];
    } elseif (isset(SEO_EXTRAS[$type])) {
        [$title, $desc] = [SEO_EXTRAS[$type][0] . $end, SEO_EXTRAS[$type][1]];
    } else {
        $page = seo_status($route, $path) === 404 ? null : seo_pages()[$key ?? '/'];
        [$title, $desc] = $page === null ? ["Page not found$end", 'There is nothing at this address.'] : [$page['title'], $page['description']];
    }
    [$title, $desc] = [og_clean($title), og_clean($desc)];
    $host = (string) ($server['HTTP_HOST'] ?? 'justanotherexplorer.com');
    $origin = 'https://' . $host;
    // guides and tools have a card each, drawn from their title
    $own = $guide !== null ? $path : ($key === '/' ? null : $key);
    $image = $origin . '/explorer/og/' . ($kind !== 'home' ? $kind . '/' . rawurlencode($id) : ($own !== null ? 'page/' . str_replace('/', '.', substr($own, 1)) : 'home')) . '.png';
    $e = fn(string $v): string => htmlspecialchars($v, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
    return '<title>' . $e($title) . '</title>' . "\n"
        . '<meta name="description" content="' . $e($desc) . '">' . "\n"
        // the site answers with and without www, so search engines need to know which address counts
        . '<link rel="canonical" href="' . $e(SEO_SITE . $path) . '">' . "\n"
        . (seo_listed($route, $path) ? '' : '<meta name="robots" content="noindex">' . "\n")
        . '<meta property="og:site_name" content="Just Another Explorer">' . "\n"
        . '<meta property="og:type" content="website">' . "\n"
        . '<meta property="og:title" content="' . $e($title) . '">' . "\n"
        . '<meta property="og:description" content="' . $e($desc) . '">' . "\n"
        . '<meta property="og:url" content="' . $e(SEO_SITE . $path) . '">' . "\n"
        . '<meta property="og:image" content="' . $e($image) . '">' . "\n"
        . '<meta property="og:image:width" content="1200">' . "\n"
        . '<meta property="og:image:height" content="630">' . "\n"
        . '<meta name="twitter:card" content="summary_large_image">' . "\n"
        . '<meta name="twitter:title" content="' . $e($title) . '">' . "\n"
        . '<meta name="twitter:description" content="' . $e($desc) . '">' . "\n"
        . '<meta name="twitter:image" content="' . $e($image) . '">' . "\n";
}
