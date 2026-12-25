<?php
declare(strict_types=1);

/**
 * Clean my wallet: closes empty token accounts, which returns their deposit, refunds the part of older deposits
 * Solana no longer asks for, and removes spending permissions.
 * The transaction is built here from what the chain says right now and only ever signed in the owner's wallet.
 */

// keeps the transaction under Solana's 1232 bytes with room for a wallet to add its own fee instructions
const CLEAN_BATCH = 18;
// a refund smaller than the network fee for one signature is not worth signing for
const CLEAN_MIN_REFUND = 5000;

/** Everything one signature could tidy: ['account','mint','program','do' => close|refund|revoke,'delegate','lamports']. $rate is today's deposit per byte. */
function clean_items(array $accounts, string $owner, float $rate): array
{
    $health = token_health($accounts, $owner);
    $items = [];
    foreach ($accounts as $entry) {
        $key = (string) ($entry['pubkey'] ?? '');
        $info = $entry['account']['data']['parsed']['info'] ?? [];
        $close = in_array($key, $health['closable'], true);
        $item = ['account' => $key, 'mint' => (string) ($info['mint'] ?? ''), 'program' => (string) ($entry['account']['owner'] ?? ''), 'delegate' => '', 'lamports' => 0];
        $held = (int) ($entry['account']['lamports'] ?? 0);
        $size = $entry['account']['space'] ?? null;
        $spare = is_int($size) ? $held - (int) ceil($rate * (128 + $size)) : 0;
        // the SOL in a wrapped SOL account is its balance, so the token program refuses to refund it
        if (!$close && $spare >= CLEAN_MIN_REFUND && !($info['isNative'] ?? false) && ($info['state'] ?? '') !== 'frozen') {
            $items[] = ['do' => 'refund', 'lamports' => $spare] + $item;
        }
        // the token program refuses every change to a frozen account
        if (!$close && (!in_array($key, array_column($health['permissions'], 'account'), true) || ($info['state'] ?? '') === 'frozen')) {
            continue;
        }
        $items[] = ['do' => $close ? 'close' : 'revoke', 'delegate' => (string) ($info['delegate'] ?? ''), 'lamports' => $close ? $held : 0] + $item;
    }
    return array_values(array_filter($items, fn($i) => in_array($i['program'], TOKEN_PROGRAMS, true)));
}

/** Null when a node did not answer: without today's deposit there is no telling what is spare. */
function clean_read(string $id, callable $rpc, int $ttl): ?array
{
    $rent = $rpc('getMinimumBalanceForRentExemption', [0], $ttl)['result'] ?? null;
    $accounts = clean_accounts($id, $rpc, $ttl);
    return !is_int($rent) || $rent <= 0 || $accounts === null ? null : clean_items($accounts, $id, $rent / 128);
}

function clean_key(array $item): string
{
    return $item['do'] . ':' . $item['account'];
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
    $keys = [$owner, ...array_values(array_unique(array_column($items, 'account'))), ...$programs];
    $at = array_flip($keys);
    $body = chr(1) . chr(0) . chr(count($programs)) . chr(count($keys)) . implode('', array_map('precheck_b58', $keys)) . precheck_b58($blockhash) . chr(count($items));
    foreach ($items as $item) {
        // CloseAccount (9) and WithdrawExcessLamports (38) take [account, destination, owner]; Revoke (5) takes [account, owner]
        $accounts = $item['do'] === 'revoke' ? [$at[$item['account']], 0] : [$at[$item['account']], 0, 0];
        $body .= chr($at[$item['program']]) . chr(count($accounts)) . implode('', array_map('chr', $accounts)) . chr(1) . chr(['close' => 9, 'refund' => 38, 'revoke' => 5][$item['do']]);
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
    $items = clean_read($id, api_rpc($rpc), TTL_LIVE);
    if ($items === null) {
        return api_error(502, 'offline');
    }
    $order = ['revoke' => 0, 'close' => 1, 'refund' => 2];
    usort($items, fn($a, $b) => [$order[$a['do']], $b['lamports']] <=> [$order[$b['do']], $a['lamports']]);
    $names = api_labels(array_filter(array_column($items, 'delegate')), $sw);
    return api_ok_body([
        'items' => array_map(fn($i) => ['key' => clean_key($i), 'do' => $i['do'], 'token' => token_view($i['mint']), 'delegate' => $i['delegate'], 'delegate_name' => $names[$i['delegate']] ?? '', 'sol' => sol_sol($i['lamports'])], array_slice($items, 0, 300)),
        'total' => count($items),
        'sol' => sol_sol((int) array_sum(array_column($items, 'lamports'))),
        'batch' => CLEAN_BATCH,
    ]);
}

/** Only accounts the chain says are this wallet's to tidy get in, whatever the page asked for. */
function api_clean(array $payload, string $ip, ?callable $rpc = null): array
{
    $owner = $payload['owner'] ?? '';
    $wanted = array_filter(is_array($payload['items'] ?? null) ? $payload['items'] : [], 'is_string');
    if (!swap_address($owner) || $wanted === []) {
        return api_error(400, 'bad-request');
    }
    if (!limits_take('swap', $ip)['allowed']) {
        return api_error(429, 'rate-limited');
    }
    $rpc = api_rpc($rpc);
    $all = clean_read($owner, $rpc, 0);
    if ($all === null) {
        return api_error(502, 'offline');
    }
    $items = array_slice(array_values(array_filter($all, fn($i) => in_array(clean_key($i), $wanted, true))), 0, CLEAN_BATCH);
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
    return api_ok_body(['transaction' => $tx, 'items' => array_map('clean_key', $items), 'sol' => sol_sol((int) array_sum(array_column($items, 'lamports')))]);
}
