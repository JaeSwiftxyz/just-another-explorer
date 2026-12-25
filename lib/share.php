<?php
declare(strict_types=1);

/**
 * Share previews: per-route meta tags for crawlers and 1200x630 PNG cards
 * rendered with GD into the normal cache directory. No LLM calls here.
 */

const OG_WIDTH = 1200;
const OG_HEIGHT = 630;
const OG_FALLBACK_TTL = 3600;

function og_font(string $name): string
{
    $map = [
        'ui' => __DIR__ . '/../assets/og/Inter.ttf',
        'mono' => __DIR__ . '/../assets/og/IBMPlexMono-Medium.ttf',
        'mono-regular' => __DIR__ . '/../assets/og/IBMPlexMono-Regular.ttf',
    ];
    return $map[$name] ?? $map['ui'];
}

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
        'share' => 'Swift Explorer — Solana explorer.',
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
        $title = $view['known'] && $view['name'] !== '' ? $view['symbol'] . ' — ' . $view['name'] : 'Token ' . sol_short($id);
        $supply = api_rpc(null)('getTokenSupply', [$id], TTL_TOKEN);
        $parts = [];
        $item = api_jup_get('https://lite-api.jup.ag/tokens/v2/search?query=' . rawurlencode($id), 60)[0] ?? null;
        if (is_array($item) && isset($item['usdPrice']) && is_numeric($item['usdPrice'])) {
            $parts[] = 'Price $' . number_format((float) $item['usdPrice'], 4);
        }
        if (is_array($item) && isset($item['mcap']) && is_numeric($item['mcap'])) {
            $parts[] = 'Market cap $' . number_format((float) $item['mcap'] / 1e6, 1) . 'M';
        }
        if (($supply['error'] ?? null) === null && isset($supply['result']['value']['uiAmountString'])) {
            $parts[] = 'Supply ' . number_format((float) $supply['result']['value']['uiAmountString'] / 1e6, 1) . 'M';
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

function og_wrap_lines(string $text, string $font, int $size, int $maxWidth, int $maxLines): array
{
    $lines = [];
    $line = '';
    foreach (preg_split('/\s+/', $text) ?: [] as $word) {
        $try = $line === '' ? $word : $line . ' ' . $word;
        $box = imagettfbbox($size, 0, $font, $try);
        $width = abs($box[2] - $box[0]);
        if ($width <= $maxWidth || $line === '') {
            $line = $try;
        } else {
            $lines[] = $line;
            $line = $word;
        }
    }
    if ($line !== '') {
        $lines[] = $line;
    }
    if (count($lines) > $maxLines) {
        $lines = array_slice($lines, 0, $maxLines);
        $last = $lines[$maxLines - 1];
        while ($last !== '' && abs(imagettfbbox($size, 0, $font, $last . '…')[2] - imagettfbbox($size, 0, $font, $last . '…')[0]) > $maxWidth) {
            $last = substr($last, 0, -1);
        }
        $lines[$maxLines - 1] = rtrim($last) . '…';
    }
    return $lines;
}

/** Render one card to PNG bytes. */
function og_render_png(array $card): string
{
    $img = imagecreatetruecolor(OG_WIDTH, OG_HEIGHT);
    $bg = imagecolorallocate($img, 29, 33, 40);
    $ink = imagecolorallocate($img, 238, 241, 246);
    $muted = imagecolorallocate($img, 148, 158, 176);
    $accent = imagecolorallocate($img, 52, 211, 153);
    $dark = imagecolorallocate($img, 4, 35, 26);
    $line = imagecolorallocate($img, 52, 58, 69);
    imagefilledrectangle($img, 0, 0, OG_WIDTH, OG_HEIGHT, $bg);

    $ui = og_font('ui');
    $mono = og_font('mono');
    $monoRegular = og_font('mono-regular');

    // brand mark + wordmark
    imagefilledrectangle($img, 70, 58, 122, 110, $accent);
    imagettftext($img, 26, 0, 82, 96, $dark, $mono, 'S');
    imagettftext($img, 26, 0, 140, 96, $ink, $ui, 'Swift Explorer');
    $right = 'jaeswift.xyz/explorer';
    $box = imagettfbbox(15, 0, $monoRegular, $right);
    imagettftext($img, 15, 0, OG_WIDTH - 70 - abs($box[2] - $box[0]), 94, $muted, $monoRegular, $right);
    imageline($img, 70, 146, OG_WIDTH - 70, 146, $line);

    imagettftext($img, 17, 0, 70, 206, $accent, $mono, strtoupper(og_clean((string) ($card['label'] ?? 'Solana explorer'))));

    $titleSize = 54;
    $titleLines = og_wrap_lines((string) $card['title'], $ui, $titleSize, OG_WIDTH - 140, 3);
    $y = 286;
    foreach ($titleLines as $titleLine) {
        imagettftext($img, $titleSize, 0, 70, $y, $ink, $ui, $titleLine);
        $y += 66;
    }

    $y += 10;
    foreach (og_wrap_lines((string) $card['subtitle'], $monoRegular, 23, OG_WIDTH - 140, 2) as $subLine) {
        imagettftext($img, 23, 0, 70, $y, $muted, $monoRegular, $subLine);
        $y += 34;
    }

    ob_start();
    imagepng($img, null, 6);
    return (string) ob_get_clean();
}

/** @return array{type:string,body:string,max_age:int} */
function og_image(string $kind, string $id): array
{
    $kind = in_array($kind, ['home', 'tx', 'address', 'token', 'validator', 'block'], true) ? $kind : 'home';
    $key = $kind === 'home' ? 'home' : $kind . '-' . sha1($id);
    $ttl = $kind === 'address' ? OG_FALLBACK_TTL : 86400;
    $dir = rpc_cache_dir();
    $file = $dir . '/og-' . $key . '.png';
    if (is_file($file) && time() - (int) filemtime($file) < $ttl) {
        return ['type' => 'image/png', 'body' => (string) file_get_contents($file), 'max_age' => $ttl];
    }
    $card = $kind === 'home' ? og_default_card() : og_card_data($kind, $id);
    $bytes = og_render_png($card);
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
    $card = $kind === 'home' ? og_default_card() : og_card_data($kind, $id);
    if ($type === 'network') {
        $card = ['label' => 'Network', 'title' => 'Solana network', 'subtitle' => 'Validators, stake and live network stats.', 'share' => 'Solana network — Swift Explorer'];
    }
    if ($type === 'learn' && $id === 'glossary') {
        $card = ['label' => 'Glossary', 'title' => 'Solana glossary', 'subtitle' => 'The words used across the Swift Explorer guides, in plain English.', 'share' => 'Solana glossary'];
    }
    if ($type === 'learn' && $id !== 'glossary') {
        $article = learn_articles()[$id] ?? ['title' => 'Learn Solana', 'summary' => 'Short, plain answers about Solana.'];
        $card = ['label' => 'Learn', 'title' => $article['title'], 'subtitle' => $article['summary'], 'share' => $article['title']];
    }
    if ($type === 'watchlist') {
        $card = ['label' => 'Watchlist', 'title' => 'Watchlist', 'subtitle' => 'Saved tokens, wallets and validators.', 'share' => 'Watchlist — Swift Explorer'];
    }
    if ($type === 'check') {
        $card = ['label' => 'Check', 'title' => 'Check before you sign', 'subtitle' => 'Paste a Solana transaction and see what it would do before you approve it.', 'share' => 'Check before you sign — Swift Explorer'];
    }
    if ($type === 'compare') {
        $card = ['label' => 'Compare', 'title' => 'Compare two wallets', 'subtitle' => 'Balances side by side, tokens in common and money sent between them.', 'share' => 'Compare two wallets — Swift Explorer'];
    }
    $host = (string) ($server['HTTP_HOST'] ?? 'jaeswift.xyz');
    $path = (string) ($server['REQUEST_URI'] ?? '/explorer/');
    $scheme = (!empty($server['HTTPS']) && $server['HTTPS'] !== 'off') ? 'https' : 'https';
    $origin = $scheme . '://' . $host;
    $image = $kind === 'home' ? $origin . '/explorer/og/home.png' : $origin . '/explorer/og/' . $kind . '/' . rawurlencode($id) . '.png';
    $title = $kind === 'home' ? (string) $card['share'] : (string) $card['share'] . ' · Swift Explorer';
    $desc = og_clean((string) $card['title'] . ' — ' . (string) $card['subtitle']);
    $e = fn(string $v): string => htmlspecialchars($v, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
    return '<title>' . $e($title) . '</title>' . "\n"
        . '<meta name="description" content="' . $e($desc) . '">' . "\n"
        . '<meta property="og:site_name" content="Swift Explorer">' . "\n"
        . '<meta property="og:type" content="website">' . "\n"
        . '<meta property="og:title" content="' . $e($title) . '">' . "\n"
        . '<meta property="og:description" content="' . $e($desc) . '">' . "\n"
        . '<meta property="og:url" content="' . $e($origin . $path) . '">' . "\n"
        . '<meta property="og:image" content="' . $e($image) . '">' . "\n"
        . '<meta property="og:image:width" content="1200">' . "\n"
        . '<meta property="og:image:height" content="630">' . "\n"
        . '<meta name="twitter:card" content="summary_large_image">' . "\n"
        . '<meta name="twitter:title" content="' . $e($title) . '">' . "\n"
        . '<meta name="twitter:description" content="' . $e($desc) . '">' . "\n"
        . '<meta name="twitter:image" content="' . $e($image) . '">' . "\n";
}
