<?php
declare(strict_types=1);

/** URL -> object type. Nothing else is routed. */

function route_for(string $uri): array
{
    $parts = parse_url($uri);
    $path = rawurldecode($parts['path'] ?? '/');
    $queryString = $parts['query'] ?? '';
    if (str_starts_with($path, '/explorer')) {
        $path = substr($path, strlen('/explorer'));
    }
    $path = '/' . trim($path, '/');
    if ($path === '/' || $path === '') {
        return ['type' => 'home', 'id' => ''];
    }

    if (preg_match('#^/logo/token/([^/]+)$#', $path, $match)) {
        return ['type' => 'logo', 'id' => $match[1]];
    }
    if (preg_match('#^/logo/validator/([^/]+)$#', $path, $match)) {
        return ['type' => 'logo_validator', 'id' => $match[1]];
    }

    if ($path === '/og/home.png') {
        return ['type' => 'og', 'id' => 'home'];
    }
    if (preg_match('#^/og/(tx|address|token|validator|block|page)/([^/]+)\.png$#', $path, $match)) {
        return ['type' => 'og', 'id' => $match[1] . '/' . $match[2]];
    }

    if (preg_match('#^/api/token/([^/]+)/chart$#', $path, $match)) {
        return ['type' => 'api_chart', 'id' => $match[1]];
    }
    if (preg_match('#^/api/address/([^/]+)/history$#', $path, $match)) {
        return ['type' => 'api_history', 'id' => $match[1]];
    }
    if (preg_match('#^/api/token/([^/]+)/holders$#', $path, $match)) {
        return ['type' => 'api_holders', 'id' => $match[1]];
    }
    if (preg_match('#^/api/address/([^/]+)/positions$#', $path, $match)) {
        return ['type' => 'api_positions', 'id' => $match[1]];
    }
    if (preg_match('#^/api/address/([^/]+)/portfolio-history$#', $path, $match)) {
        return ['type' => 'api_portfolio', 'id' => $match[1]];
    }
    if ($path === '/api/leaders') {
        return ['type' => 'api_leaders', 'id' => ''];
    }
    if ($path === '/api/swap/fee') {
        return ['type' => 'api_swap_fee', 'id' => ''];
    }
    if (preg_match('#^/api/address/([^/]+)/nfts$#', $path, $match)) {
        return ['type' => 'api_nfts', 'id' => $match[1]];
    }
    if ($path === '/api/swap/quote') {
        return ['type' => 'api_swap_quote', 'id' => ''];
    }
    if ($path === '/api/swap') {
        return ['type' => 'api_swap', 'id' => ''];
    }
    if (preg_match('#^/api/address/([^/]+)/story$#', $path, $match)) {
        return ['type' => 'api_story', 'id' => $match[1]];
    }
    if (preg_match('#^/api/address/([^/]+)/trail$#', $path, $match)) {
        return ['type' => 'api_trail', 'id' => $match[1]];
    }
    if (preg_match('#^/api/address/([^/]+)/recap$#', $path, $match)) {
        return ['type' => 'api_recap', 'id' => $match[1]];
    }
    if (preg_match('#^/api/address/([^/]+)/latest$#', $path, $match)) {
        return ['type' => 'api_latest', 'id' => $match[1]];
    }
    if (preg_match('#^/api/address/([^/]+)/(live|pnl|year)$#', $path, $match)) {
        return ['type' => 'api_' . $match[2], 'id' => $match[1]];
    }
    if (preg_match('#^/api/address/([^/]+)/(ask|at|week|sent|clean|past|stake|name|lap)$#', $path, $match)) {
        return ['type' => 'api_' . $match[2], 'id' => $match[1]];
    }
    if (preg_match('#^/api/trace/([^/]+/[^/]+)$#', $path, $match)) {
        return ['type' => 'api_trace', 'id' => $match[1]];
    }
    if (preg_match('#^/api/(scam|life)/([^/]+)$#', $path, $match)) {
        return ['type' => 'api_' . $match[1], 'id' => $match[2]];
    }
    if (preg_match('#^/api/name/([^/]+)$#', $path, $match)) {
        return ['type' => 'api_resolve', 'id' => $match[1]];
    }
    if ($path === '/api/clean') {
        return ['type' => 'api_clean_build', 'id' => ''];
    }
    if ($path === '/api/city') {
        return ['type' => 'api_city', 'id' => ''];
    }
    if ($path === '/api/stocks') {
        return ['type' => 'api_stocks', 'id' => ''];
    }
    if ($path === '/api/whales') {
        return ['type' => 'api_whales', 'id' => ''];
    }
    if (preg_match('#^/api/token/([^/]+)/links$#', $path, $match)) {
        return ['type' => 'api_links', 'id' => $match[1]];
    }
    if (preg_match('#^/api/compare/([^/]+/[^/]+)$#', $path, $match)) {
        return ['type' => 'api_compare', 'id' => $match[1]];
    }
    if ($path === '/api/precheck' || $path === '/api/alerts') {
        return ['type' => 'api_' . substr($path, 5), 'id' => ''];
    }
    if ($path === '/api/alerts/news') {
        return ['type' => 'api_alert_news', 'id' => ''];
    }
    if ($path === '/api/daily') {
        return ['type' => 'api_daily', 'id' => ''];
    }
    if (preg_match('#^/api/validator/([^/]+)$#', $path, $match)) {
        return ['type' => 'api_validator', 'id' => $match[1]];
    }
    if ($path === '/api/blocks') {
        return ['type' => 'api_blocks', 'id' => ''];
    }
    if ($path === '/api/home') {
        return ['type' => 'api_home', 'id' => ''];
    }
    if ($path === '/api/search') {
        return ['type' => 'api_search', 'id' => ''];
    }
    if (preg_match('#^/api/(tx|address|block|token)/([^/]+)$#', $path, $match)) {
        return ['type' => 'api_' . $match[1], 'id' => $match[2]];
    }
    if (preg_match('#^/api/(network|validators|explain)$#', $path, $match)) {
        return ['type' => 'api_' . $match[1], 'id' => ''];
    }

    if ($path === '/api/healthz') {
        return ['type' => 'healthz', 'id' => ''];
    }
    if (preg_match('#^/api(/|$)#', $path)) {
        return ['type' => 'api_unknown', 'id' => ''];
    }

    if (preg_match('#^/learn(?:/([a-z0-9-]+))?$#', $path, $match)) {
        return ['type' => 'learn', 'id' => $match[1] ?? ''];
    }
    if (preg_match('#^/address/([^/]+)/history$#', $path, $match) && sol_detect($match[1])['type'] === 'address') {
        return ['type' => 'address', 'id' => $match[1]];
    }
    if (preg_match('#^/address/([^/]+)/(victory-lap|walk-of-shame)$#', $path, $match) && sol_detect($match[1])['type'] === 'address') {
        return ['type' => $match[2], 'id' => $match[1]];
    }
    if (in_array($path, ['/network', '/check', '/swap', '/watchlist'], true)) {
        return ['type' => substr($path, 1), 'id' => ''];
    }
    if ($path === '/robots.txt' || $path === '/sitemap.xml') {
        return ['type' => substr($path, 1), 'id' => ''];
    }
    if (preg_match('#^/(scam-check|clean|hacked|whales|stocks|card|city)(/|$)#', $path, $match)) {
        return ['type' => $match[1], 'id' => ''];
    }
    if (preg_match('#^/receipt/([^/]+)$#', $path, $match) && sol_detect($match[1])['type'] === 'tx') {
        return ['type' => 'receipt', 'id' => $match[1]];
    }
    if (preg_match('#^/compare(/|$)#', $path)) {
        return ['type' => 'compare', 'id' => ''];
    }

    $segments = array_values(array_filter(explode('/', trim($path, '/')), fn($s) => $s !== ''));
    $route = $segments[0] ?? '';
    $rest = implode('/', array_slice($segments, 1));

    if (in_array($route, ['validator', 'token'], true) && sol_detect($rest)['type'] === 'address') {
        return ['type' => $route, 'id' => $rest];
    }

    if ($route === 'search') {
        parse_str($queryString, $query);
        $rest = (string) ($query['q'] ?? '');
        $route = '';
    }

    $detected = sol_detect($rest);
    if ($route !== '' && in_array($route, ['tx', 'address', 'block'], true)) {
        return $detected['type'] === $route ? $detected : ['type' => 'unknown', 'id' => $rest];
    }
    return $detected;
}

