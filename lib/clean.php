<?php
declare(strict_types=1);

/**
 * Clean my wallet: closes empty token accounts, which returns their deposit, and removes spending permissions.
 * The transaction is built here from what the chain says right now and only ever signed in the owner's wallet.
 */

// keeps the transaction under Solana's 1232 bytes with room for a wallet to add its own fee instructions
const CLEAN_BATCH = 18;

/** Everything one signature could tidy: ['account','mint','program','do' => close|revoke,'delegate','lamports'] */
function clean_items(array $accounts, string $owner): array
{
    $health = token_health($accounts, $owner);
    $items = [];
    foreach ($accounts as $entry) {
        $key = (string) ($entry['pubkey'] ?? '');
        $info = $entry['account']['data']['parsed']['info'] ?? [];
        $close = in_array($key, $health['closable'], true);
        // the token program refuses every change to a frozen account
        if (!$close && (!in_array($key, array_column($health['permissions'], 'account'), true) || ($info['state'] ?? '') === 'frozen')) {
            continue;
        }
        $items[] = [
            'account' => $key, 'mint' => (string) ($info['mint'] ?? ''), 'program' => (string) ($entry['account']['owner'] ?? ''),
            'do' => $close ? 'close' : 'revoke', 'delegate' => (string) ($info['delegate'] ?? ''), 'lamports' => $close ? (int) ($entry['account']['lamports'] ?? 0) : 0,
        ];
    }
    return array_values(array_filter($items, fn($i) => in_array($i['program'], TOKEN_PROGRAMS, true)));
}

function clean_accounts(string $id, callable $rpc, int $ttl): ?array
{
    $accounts = [];
    foreach (TOKEN_PROGRAMS as $program) {
        $found = $rpc('getTokenAccountsByOwner', [$id, ['programId' => $program], ['encoding' => 'jsonParsed', 'commitment' => 'confirmed']], $ttl);
        if (($found['error'] ?? null) !== null) {
            return null;
        }
        $accounts = [...$accounts, ...($found['result']['value'] ?? [])];
    }
    return $accounts;
}

/** An unsigned legacy transaction: one instruction per item, paid and signed by the owner, deposits returned to the owner. */
function clean_transaction(string $owner, array $items, string $blockhash): string
{
    $programs = array_values(array_unique(array_column($items, 'program')));
    $keys = [$owner, ...array_column($items, 'account'), ...$programs];
    $at = array_flip($keys);
    $body = chr(1) . chr(0) . chr(count($programs)) . chr(count($keys)) . implode('', array_map('precheck_b58', $keys)) . precheck_b58($blockhash) . chr(count($items));
    foreach ($items as $item) {
        // CloseAccount is 9 with [account, destination, owner]; Revoke is 5 with [account, owner]
        $accounts = $item['do'] === 'close' ? [$at[$item['account']], 0, 0] : [$at[$item['account']], 0];
        $body .= chr($at[$item['program']]) . chr(count($accounts)) . implode('', array_map('chr', $accounts)) . chr(1) . chr($item['do'] === 'close' ? 9 : 5);
    }
    return chr(1) . str_repeat("\0", 64) . $body;
}

function api_clean_list(string $id, string $ip, ?callable $rpc = null, ?callable $sw = null): array
{
    if ($limited = api_gate($ip)) {
        return $limited;
    }
    if (sol_detect($id)['type'] !== 'address' || !sol_base58($id)) {
        return api_error(400, 'unknown');
    }
    $accounts = clean_accounts($id, api_rpc($rpc), TTL_LIVE);
    if ($accounts === null) {
        return api_error(502, 'offline');
    }
    $items = clean_items($accounts, $id);
    usort($items, fn($a, $b) => [$b['do'], $b['lamports']] <=> [$a['do'], $a['lamports']]);
    $names = api_labels(array_filter(array_column($items, 'delegate')), $sw);
    return api_ok_body([
        'items' => array_map(fn($i) => ['account' => $i['account'], 'do' => $i['do'], 'token' => token_view($i['mint']), 'delegate' => $i['delegate'], 'delegate_name' => $names[$i['delegate']] ?? '', 'sol' => sol_sol($i['lamports'])], array_slice($items, 0, 300)),
        'total' => count($items),
        'sol' => sol_sol((int) array_sum(array_column($items, 'lamports'))),
        'batch' => CLEAN_BATCH,
    ]);
}

/** Only accounts the chain says are this wallet's to tidy get in, whatever the page asked for. */
function api_clean(array $payload, string $ip, ?callable $rpc = null): array
{
    $owner = $payload['owner'] ?? '';
    $wanted = array_filter(is_array($payload['accounts'] ?? null) ? $payload['accounts'] : [], 'is_string');
    if (!swap_address($owner) || $wanted === []) {
        return api_error(400, 'bad-request');
    }
    if (!limits_take('swap', $ip)['allowed']) {
        return api_error(429, 'rate-limited');
    }
    $rpc = api_rpc($rpc);
    $accounts = clean_accounts($owner, $rpc, 0);
    if ($accounts === null) {
        return api_error(502, 'offline');
    }
    $items = array_slice(array_values(array_filter(clean_items($accounts, $owner), fn($i) => in_array($i['account'], $wanted, true))), 0, CLEAN_BATCH);
    if ($items === []) {
        return api_error(404, 'nothing-to-clean');
    }
    $hash = $rpc('getLatestBlockhash', [['commitment' => 'confirmed']], 0)['result']['value']['blockhash'] ?? '';
    if ($hash === '') {
        return api_error(502, 'offline');
    }
    $tx = base64_encode(clean_transaction($owner, $items, $hash));
    $run = $rpc('simulateTransaction', [$tx, ['encoding' => 'base64', 'sigVerify' => false, 'commitment' => 'confirmed']], 0);
    if (($run['error'] ?? null) !== null) {
        return str_starts_with((string) $run['error'], 'rpc:') ? api_error(422, 'clean-refused') : api_rpc_error($run['error']);
    }
    if (($run['result']['value']['err'] ?? null) !== null) {
        return api_error(422, 'clean-refused');
    }
    return api_ok_body(['transaction' => $tx, 'accounts' => array_column($items, 'account'), 'sol' => sol_sol((int) array_sum(array_column($items, 'lamports')))]);
}
