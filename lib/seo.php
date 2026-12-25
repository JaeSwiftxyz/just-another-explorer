<?php
declare(strict_types=1);

/**
 * What search engines and AI assistants get. Most of them never run the app's JavaScript,
 * so the page's words are sent with it and the app replaces them when it starts.
 */

const SEO_SITE = 'https://justanotherexplorer.com';
const SEO_NAME = 'Just Another Explorer';
const SEO_SITEMAP_TTL = 86400;
/** Pages about one wallet or one transaction: endless, thin and costly to read, so they stay out of search. */
const SEO_PRIVATE = ['/tx/', '/address/', '/block/', '/receipt/', '/search', '/compare/', '/card/', '/scam-check/', '/clean/', '/hacked/'];
/** These fetch one link because a person shared it or asked about it, so they may read anything. */
const SEO_READERS = ['Twitterbot', 'facebookexternalhit', 'LinkedInBot', 'Slackbot', 'Discordbot', 'TelegramBot', 'WhatsApp', 'ChatGPT-User', 'Claude-User', 'Perplexity-User'];

/** Films and receipts belong to one wallet or payment, so they have a title but no place in search. */
const SEO_EXTRAS = [
    'victory-lap' => ['Victory lap', 'The best moments of a Solana wallet, turned into a 15 second film.'],
    'walk-of-shame' => ['Walk of shame', 'The worst moments of a Solana wallet, turned into a 15 second film.'],
    'receipt' => ['Payment receipt', 'A printable receipt for a Solana payment, checked against the blockchain.'],
];

/** Title, description, heading and questions for each public page, shared with the app. */
function seo_pages(): array
{
    static $pages = null;
    return $pages ??= json_decode((string) file_get_contents(__DIR__ . '/pages.json'), true);
}

function seo_path(string $uri): string
{
    $path = preg_replace('#^/explorer(?=/|$)#', '', (string) strtok($uri, '?')) ?? '';
    return '/' . trim($path, '/');
}

/** The public page an address belongs to: /clean/<wallet> is still the clean page. Null when it is not one of them. */
function seo_key(array $route, string $path): ?string
{
    $own = '/' . $route['type'];
    return $own !== '/learn' && isset(seo_pages()[$own]) ? $own : (isset(seo_pages()[$path]) ? $path : null);
}

/** Worth listing in a search engine: our own pages, guides, verified tokens and known validators. */
function seo_listed(array $route, string $path): bool
{
    return match ($route['type']) {
        'token' => token_meta($route['id']) !== null,
        'validator' => (validator_meta($route['id'])['name'] ?? '') !== '',
        'learn' => isset(seo_pages()[$path]) || isset(learn_articles()[$route['id']]),
        default => isset(seo_pages()[$path]),
    };
}

function seo_status(array $route, string $path): int
{
    $missing = $route['type'] === 'learn' ? !seo_listed($route, $path) : $route['type'] === 'unknown' && !isset(seo_pages()[$path]) && $path !== '/search';
    return $missing ? 404 : 200;
}

function seo_robots(): string
{
    $readers = implode("\n", array_map(fn($name) => "User-agent: $name", SEO_READERS));
    return "User-agent: *\n" . implode("\n", array_map(fn($path) => "Disallow: $path", SEO_PRIVATE)) . "\n\n$readers\nDisallow:\n\nSitemap: " . SEO_SITE . "/sitemap.xml\n";
}

function seo_sitemap(?callable $jup = null, ?callable $validators = null): string
{
    $file = rpc_cache_dir() . '/sitemap.xml';
    if (is_file($file) && time() - (int) filemtime($file) < SEO_SITEMAP_TTL) {
        return (string) file_get_contents($file);
    }
    $jup ??= fn(string $url) => api_jup_get($url, 3600);
    $traded = $jup('https://lite-api.jup.ag/tokens/v2/toptraded/24h?limit=100');
    $all = ($validators ?? fn() => api_validators()['body']['validators'] ?? [])();
    $tokens = array_filter(array_column(is_array($traded) ? $traded : [], 'id'), fn($mint) => is_string($mint) && token_meta($mint) !== null);
    $named = array_filter($all, fn($v) => (validator_meta((string) ($v['vote'] ?? ''))['name'] ?? '') !== '');
    $paths = [
        ...array_keys(seo_pages()),
        ...array_map(fn($slug) => "/learn/$slug", array_keys(learn_articles())),
        ...array_map(fn($mint) => "/token/$mint", $tokens),
        ...array_map(fn($v) => '/validator/' . $v['vote'], array_slice($named, 0, 100)),
    ];
    $xml = '<?xml version="1.0" encoding="UTF-8"?>' . "\n" . '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' . "\n"
        . implode('', array_map(fn($path) => '<url><loc>' . SEO_SITE . ($path === '/' ? '/' : $path) . "</loc></url>\n", array_values(array_unique($paths)))) . "</urlset>\n";
    // a day with half a list would hide pages that are fine, so only a full one is kept
    if ($tokens !== [] && $named !== []) {
        @mkdir(dirname($file), 0775, true);
        file_put_contents($file, $xml);
    }
    return $xml;
}

/** Facts about the page in the form search engines read. */
function seo_schema(array $route, string $path): string
{
    $home = ['@type' => 'WebSite', '@id' => SEO_SITE . '/#site', 'name' => SEO_NAME, 'alternateName' => 'JAE', 'url' => SEO_SITE . '/', 'inLanguage' => 'en-GB'];
    $maker = ['@type' => 'Organization', 'name' => SEO_NAME, 'url' => SEO_SITE . '/', 'logo' => SEO_SITE . '/explorer/app/apple-touch-icon.png'];
    $page = seo_pages()[$path] ?? null;
    $guide = $route['type'] === 'learn' ? learn_articles()[$route['id']] ?? null : null;
    $url = SEO_SITE . $path;
    $graph = [];
    if ($guide !== null) {
        $crumb = fn(int $at, string $name, string $to) => ['@type' => 'ListItem', 'position' => $at, 'name' => $name, 'item' => $to];
        $graph = [
            ['@type' => 'Article', 'headline' => $guide['title'], 'description' => $guide['summary'], 'url' => $url, 'mainEntityOfPage' => $url, 'image' => SEO_SITE . '/explorer/og/home.png', 'inLanguage' => 'en-GB', 'author' => $maker, 'publisher' => $maker],
            ['@type' => 'BreadcrumbList', 'itemListElement' => [$crumb(1, SEO_NAME, SEO_SITE . '/'), $crumb(2, 'Learn Solana', SEO_SITE . '/learn'), $crumb(3, $guide['title'], $url)]],
        ];
    } elseif ($page !== null && !str_starts_with($path, '/learn')) {
        $app = ['@type' => 'WebApplication', 'name' => $path === '/' ? SEO_NAME : $page['heading'], 'description' => $page['description'], 'url' => $url, 'applicationCategory' => 'FinanceApplication', 'operatingSystem' => 'Any', 'isAccessibleForFree' => true, 'offers' => ['@type' => 'Offer', 'price' => '0', 'priceCurrency' => 'USD'], 'publisher' => $maker];
        $graph = $path === '/' ? [$home, $app] : [$app];
    }
    return $graph === [] ? '' : '<script type="application/ld+json">' . json_encode(['@context' => 'https://schema.org', '@graph' => $graph], JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_HEX_TAG) . "</script>\n";
}

/** The page's own words as plain HTML. $card is the share card, for pages whose words come from the blockchain. */
function seo_body(array $route, string $path, array $card): string
{
    $e = fn(string $v): string => htmlspecialchars($v, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
    $link = fn(string $to, string $name, string $note = '') => '<li><a href="' . $e($to) . '">' . $e($name) . '</a>' . ($note === '' ? '' : ' ' . $e($note)) . '</li>';
    $parts = fn(array $sections) => implode('', array_map(fn($s) => '<h2>' . $e($s[0]) . '</h2><p>' . $e($s[1]) . '</p>', $sections));
    $page = seo_pages()[seo_key($route, $path) ?? ''] ?? null;
    $guide = $route['type'] === 'learn' ? learn_articles()[$route['id']] ?? null : null;
    [$card['title'], $card['subtitle']] = SEO_EXTRAS[$route['type']] ?? [$card['title'] ?? '', $card['subtitle'] ?? ''];
    if (seo_status($route, $path) === 404) {
        $body = '<h1>Page not found</h1><p>There is nothing at this address.</p>';
    } elseif ($guide !== null) {
        $body = '<h1>' . $e($guide['title']) . '</h1><p>' . $e($guide['summary']) . '</p>' . $parts($guide['sections']);
    } elseif ($page !== null) {
        $body = '<h1>' . $e($page['heading']) . '</h1><p>' . $e($page['description']) . '</p>' . $parts($page['about']);
    } else {
        $body = '<h1>' . $e($card['title']) . '</h1><p>' . $e($card['subtitle']) . '</p>';
    }
    if ($path === '/learn/glossary') {
        $body .= '<dl>' . implode('', array_map(fn($g) => '<dt>' . $e($g['term']) . '</dt><dd>' . $e($g['definition']) . '</dd>', json_decode((string) file_get_contents(__DIR__ . '/glossary.json'), true))) . '</dl>';
    }
    if ($route['type'] === 'learn' || $path === '/') {
        foreach (learn_categories() as $category) {
            $body .= '<h2>' . $e($category['category']) . '</h2><ul>' . implode('', array_map(fn($a) => $link('/learn/' . $a['slug'], $a['title'], $a['summary']), $category['articles'])) . '</ul>';
        }
    }
    $tools = array_filter(seo_pages(), fn($to) => $to !== $path, ARRAY_FILTER_USE_KEY);
    return '<main class="shell boot">' . $body . '<h2>More from ' . SEO_NAME . '</h2><ul>' . implode('', array_map(fn($to, $p) => $link($to, $p['heading'], $path === '/' ? $p['description'] : ''), array_keys($tools), $tools)) . '</ul></main>';
}
