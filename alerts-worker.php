<?php
declare(strict_types=1);

/** Looks at every watched wallet once. A systemd timer runs it twice a minute (see deploy.sh). */

if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}
putenv('SX_PUBLIC_FIRST=1');
foreach (['solana', 'routes', 'rpc', 'facts', 'explain', 'limits', 'meta', 'logo', 'logos', 'validators', 'api', 'share', 'known', 'extras', 'insight', 'care', 'perps', 'pnl', 'alerts'] as $file) {
    require_once __DIR__ . '/lib/' . $file . '.php';
}
alerts_round(
    fn(string $method, array $params, int $ttl) => rpc_call($method, $params, $ttl),
    function (string $id): ?array {
        $out = api_positions($id, 'alerts-' . $id);
        // half an answer could hide a trade, and forgetting it would warn twice
        return $out['status'] === 200 && !in_array(true, $out['body']['errors'] ?? [], true) ? $out['body']['positions'] : null;
    },
    'alerts_wake',
    time(),
);
