<?php
declare(strict_types=1);

/**
 * Front controller. JSON API and token logos; every other path is the SPA shell.
 * No other chains, no token directory, no settings, no accounts.
 */

require_once __DIR__ . '/lib/solana.php';
require_once __DIR__ . '/lib/routes.php';
require_once __DIR__ . '/lib/rpc.php';
require_once __DIR__ . '/lib/facts.php';
require_once __DIR__ . '/lib/explain.php';
require_once __DIR__ . '/lib/limits.php';
require_once __DIR__ . '/lib/meta.php';
require_once __DIR__ . '/lib/logo.php';
require_once __DIR__ . '/lib/logos.php';
require_once __DIR__ . '/lib/validators.php';
require_once __DIR__ . '/lib/api.php';
require_once __DIR__ . '/lib/share.php';
require_once __DIR__ . '/lib/cards.php';
require_once __DIR__ . '/lib/known.php';
require_once __DIR__ . '/lib/extras.php';
require_once __DIR__ . '/lib/home.php';
require_once __DIR__ . '/lib/insight.php';
require_once __DIR__ . '/lib/care.php';
require_once __DIR__ . '/lib/swap.php';
require_once __DIR__ . '/lib/nfts.php';
require_once __DIR__ . '/lib/perps.php';
require_once __DIR__ . '/lib/live.php';
require_once __DIR__ . '/lib/pnl.php';
require_once __DIR__ . '/lib/precheck.php';
require_once __DIR__ . '/lib/alerts.php';
require_once __DIR__ . '/lib/ledger.php';
require_once __DIR__ . '/lib/clean.php';
require_once __DIR__ . '/lib/market.php';
require_once __DIR__ . '/lib/past.php';
require_once __DIR__ . '/lib/names.php';
require_once __DIR__ . '/lib/stake.php';
require_once __DIR__ . '/lib/lap.php';
require_once __DIR__ . '/lib/stocks.php';
require_once __DIR__ . '/lib/city.php';
require_once __DIR__ . '/lib/seo.php';

function client_ip(): string
{
    return $_SERVER['HTTP_X_REAL_IP'] ?? $_SERVER['REMOTE_ADDR'] ?? '?';
}

function json_out(array $payload, int $status = 200): void
{
    http_response_code($status);
    header('content-type: application/json');
    header('cache-control: no-store');
    header('x-robots-tag: noindex');
    echo json_encode($payload);
}

$route = route_for($_SERVER['REQUEST_URI'] ?? '/');

switch ($route['type']) {
    case 'healthz':
        json_out(['ok' => true, 'chain' => 'solana']);
        break;

    case 'logo':
        $out = logo_resolve($route['id']);
        header('content-type: ' . $out['type']);
        header('x-content-type-options: nosniff');
        header('cache-control: public, max-age=' . $out['max_age'] . ($out['max_age'] >= 86400 ? ', immutable' : ''));
        echo $out['body'];
        break;

    case 'logo_validator':
        $out = logo_resolve_validator($route['id']);
        header('content-type: ' . $out['type']);
        header('x-content-type-options: nosniff');
        header('cache-control: public, max-age=' . $out['max_age'] . ($out['max_age'] >= 86400 ? ', immutable' : ''));
        echo $out['body'];
        break;

    case 'og':
        $parts = explode('/', $route['id'], 2);
        $out = og_image($parts[0], $parts[1] ?? '');
        header('content-type: image/png');
        header('x-content-type-options: nosniff');
        header('cache-control: public, max-age=' . $out['max_age']);
        echo $out['body'];
        break;

    case 'api_tx':
    case 'api_address':
    case 'api_block':
    case 'api_token':
        $res = match ($route['type']) {
            'api_tx' => api_tx($route['id'], client_ip()),
            'api_address' => api_address($route['id'], client_ip(), fresh: isset($_GET['fresh'])),
            'api_block' => api_block($route['id'], client_ip()),
            'api_token' => api_token($route['id'], client_ip()),
        };
        json_out($res['body'], $res['status']);
        break;

    case 'api_validator':
        $res = api_validator($route['id']);
        json_out($res['body'], $res['status']);
        break;

    case 'api_holders':
    case 'api_story':
    case 'api_trail':
    case 'api_recap':
        $res = match ($route['type']) {
            'api_holders' => api_holders($route['id'], client_ip()),
            'api_trail' => api_trail($route['id'], client_ip()),
            'api_story' => api_story($route['id'], client_ip()),
            default => api_recap($route['id'], client_ip()),
        };
        json_out($res['body'], $res['status']);
        break;

    case 'api_live':
    case 'api_pnl':
    case 'api_year':
    case 'api_links':
    case 'api_compare':
        $res = match ($route['type']) {
            'api_live' => api_live($route['id'], (string) ($_GET['after'] ?? ''), client_ip()),
            'api_pnl' => api_pnl($route['id'], client_ip()),
            'api_year' => api_year($route['id'], client_ip()),
            'api_links' => api_holder_links($route['id'], client_ip()),
            default => api_compare(...explode('/', $route['id'], 2), ip: client_ip()),
        };
        json_out($res['body'], $res['status']);
        break;

    case 'api_at':
    case 'api_week':
    case 'api_sent':
    case 'api_clean':
    case 'api_trace':
    case 'api_scam':
    case 'api_life':
    case 'api_whales':
    case 'api_stocks':
    case 'api_city':
    case 'api_past':
    case 'api_stake':
    case 'api_name':
    case 'api_lap':
    case 'api_resolve':
        $res = match ($route['type']) {
            'api_at' => api_at($route['id'], (string) ($_GET['date'] ?? ''), client_ip()),
            'api_week' => api_week($route['id'], client_ip()),
            'api_sent' => api_sent($route['id'], client_ip()),
            'api_clean' => api_clean_list($route['id'], client_ip()),
            'api_trace' => api_trace(...explode('/', $route['id'], 2), ip: client_ip()),
            'api_scam' => api_scam($route['id'], client_ip()),
            'api_life' => api_life($route['id'], client_ip()),
            'api_past' => api_past($route['id'], $_GET, client_ip()),
            'api_stake' => api_stake($route['id'], client_ip()),
            'api_name' => api_wallet_name($route['id'], client_ip()),
            'api_lap' => api_lap($route['id'], client_ip()),
            'api_stocks' => api_stocks(),
            'api_city' => api_city(),
            'api_resolve' => api_name($route['id'], client_ip()),
            default => api_whales((int) ($_GET['min'] ?? WHALE_FLOORS[0])),
        };
        json_out($res['body'], $res['status']);
        break;

    case 'api_ask':
    case 'api_clean_build':
    case 'api_precheck':
    case 'api_alerts':
    case 'api_alert_news':
        $payload = json_decode((string) file_get_contents('php://input', length: 20000), true);
        $payload = is_array($payload) ? $payload : null;
        $res = match ($route['type']) {
            'api_ask' => api_ask($route['id'], is_string($payload['q'] ?? null) ? $payload['q'] : '', client_ip()),
            'api_clean_build' => api_clean($payload ?? [], client_ip()),
            'api_precheck' => api_precheck(is_string($payload['tx'] ?? null) ? $payload['tx'] : '', client_ip()),
            'api_alerts' => api_alerts($_SERVER['REQUEST_METHOD'] === 'POST' ? $payload ?? [] : null, client_ip()),
            default => api_alert_news($payload ?? [], client_ip()),
        };
        json_out($res['body'], $res['status']);
        break;

    case 'api_latest':
    case 'api_daily':
        $res = $route['type'] === 'api_latest' ? api_latest($route['id'], client_ip()) : api_daily();
        json_out($res['body'], $res['status']);
        break;

    case 'api_portfolio':
        $res = api_portfolio_history($route['id'], client_ip());
        json_out($res['body'], $res['status']);
        break;

    case 'api_leaders':
        $res = api_leaders();
        json_out($res['body'], $res['status']);
        break;

    case 'api_history':
        $res = api_history($route['id'], client_ip());
        json_out($res['body'], $res['status']);
        break;

    case 'api_positions':
        $res = api_positions($route['id'], client_ip());
        json_out($res['body'], $res['status']);
        break;

    case 'api_nfts':
        $res = api_nfts($route['id'], client_ip());
        json_out($res['body'], $res['status']);
        break;

    case 'api_swap_fee':
        $res = api_swap_fee(client_ip(), $_GET);
        json_out($res['body'], $res['status']);
        break;

    case 'api_swap_quote':
        $res = api_swap_quote($_GET, client_ip());
        json_out($res['body'], $res['status']);
        break;

    case 'api_swap':
        $payload = json_decode((string) file_get_contents('php://input'), true);
        $res = api_swap(is_array($payload) ? $payload : [], client_ip());
        json_out($res['body'], $res['status']);
        break;

    case 'api_blocks':
        $res = api_blocks();
        json_out($res['body'], $res['status']);
        break;

    case 'api_home':
        $res = api_home();
        json_out($res['body'], $res['status']);
        break;

    case 'api_search':
        $res = api_search((string) ($_GET['q'] ?? ''));
        json_out($res['body'], $res['status']);
        break;

    case 'api_chart':
        $res = api_token_chart($route['id'], (string) ($_GET['range'] ?? '24h'));
        json_out($res['body'], $res['status']);
        break;

    case 'api_network':
    case 'api_validators':
        $res = $route['type'] === 'api_network' ? api_network() : api_validators();
        json_out($res['body'], $res['status']);
        break;

    case 'api_explain':
        $payload = json_decode((string) file_get_contents('php://input'), true);
        $res = api_explain(is_array($payload) ? $payload : [], client_ip());
        json_out($res['body'], $res['status']);
        break;

    case 'api_unknown':
        json_out(['ok' => false, 'error' => 'not-found'], 404);
        break;

    case 'robots.txt':
        header('content-type: text/plain; charset=utf-8');
        echo seo_robots();
        break;

    case 'sitemap.xml':
        header('content-type: application/xml; charset=utf-8');
        echo seo_sitemap();
        break;

    default:
        $shell = __DIR__ . '/app/index.html';
        if (!is_file($shell)) {
            http_response_code(503);
            header('content-type: text/plain; charset=utf-8');
            echo 'Explorer UI not built.';
            break;
        }
        $html = (string) file_get_contents($shell);
        $html = preg_replace('#<title>.*?</title>\s*#s', '', $html, 1) ?? $html;
        $path = seo_path($_SERVER['REQUEST_URI'] ?? '/');
        $html = str_replace(['<!--OG-->', '<div id="root"></div>'], [og_meta_tags($route, $_SERVER) . seo_schema($route, $path), '<div id="root">' . seo_body($route, $path, og_card_data($route['type'], $route['id'])) . '</div>'], $html);
        http_response_code(seo_status($route, $path));
        header('content-type: text/html; charset=utf-8');
        header('cache-control: no-cache');
        echo $html;
}
