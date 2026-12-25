<?php
declare(strict_types=1);

/** SOL a wallet has staked itself: which validators have it, what state it is in, and what it earned lately. */

const STAKE_SHOWN = 30;
const STAKE_EPOCHS = 14;
const STAKE_NEVER = '18446744073709551615';

/** active, starting, stopping or idle. Idle SOL can be taken out and earns nothing. */
function stake_state(?array $delegation, int $epoch): string
{
    if ($delegation === null) {
        return 'idle';
    }
    $start = (string) ($delegation['activationEpoch'] ?? '0');
    $stop = (string) ($delegation['deactivationEpoch'] ?? STAKE_NEVER);
    if ($stop !== STAKE_NEVER) {
        return $start !== $stop && (int) $stop >= $epoch ? 'stopping' : 'idle';
    }
    return $start !== STAKE_NEVER && (int) $start >= $epoch ? 'starting' : 'active';
}

function api_stake(string $id, string $ip, ?callable $rpc = null, ?callable $prices = null, ?callable $sw = null, ?int $now = null): array
{
    if (sol_detect($id)['type'] !== 'address' || !sol_base58($id)) {
        return api_error(400, 'unknown');
    }
    $file = rpc_cache_dir() . '/stake-' . sha1($id) . '.json';
    if ($now === null && ($saved = saved_body($file, 600)) !== null) {
        return api_ok_body($saved);
    }
    if (!limits_take('stake', $ip)['allowed']) {
        return api_error(429, 'rate-limited');
    }
    $rpc = api_rpc($rpc);
    // byte 44 holds the one key that can take the SOL out, which is the owner in every sense that matters
    $found = $rpc('getProgramAccounts', [STAKE_PROGRAM, ['encoding' => 'jsonParsed', 'filters' => [['memcmp' => ['offset' => 44, 'bytes' => $id]]]]], 0);
    $info = $rpc('getEpochInfo', [], TTL_NETWORK);
    if (($found['error'] ?? $info['error'] ?? null) !== null) {
        return api_rpc_error($found['error'] ?? $info['error']);
    }
    $epoch = (int) ($info['result']['epoch'] ?? 0);
    $accounts = [];
    foreach ($found['result'] ?? [] as $entry) {
        $data = $entry['account']['data']['parsed']['info'] ?? [];
        $delegation = $data['stake']['delegation'] ?? null;
        $until = (int) ($data['meta']['lockup']['unixTimestamp'] ?? 0);
        $accounts[] = [
            'account' => (string) $entry['pubkey'], 'lamports' => (int) ($entry['account']['lamports'] ?? 0), 'state' => stake_state($delegation, $epoch),
            'vote' => (string) ($delegation['voter'] ?? ''), 'since' => $delegation === null ? null : (int) $delegation['activationEpoch'], 'locked_until' => $until > ($now ?? time()) ? $until : null,
        ];
    }
    usort($accounts, fn($a, $b) => $b['lamports'] <=> $a['lamports']);
    $total = array_sum(array_column($accounts, 'lamports'));
    $count = count($accounts);
    $states = array_count_values(array_column($accounts, 'state'));
    $shown = array_slice($accounts, 0, STAKE_SHOWN);

    $rewards = [];
    $earning = array_column(array_filter($shown, fn($a) => $a['state'] === 'active' || $a['state'] === 'stopping'), 'account');
    for ($past = $epoch - STAKE_EPOCHS; $earning !== [] && $past < $epoch; $past++) {
        // a finished epoch never changes, but the newest one is still being paid out
        $paid = $rpc('getInflationReward', [$earning, ['epoch' => $past]], $past === $epoch - 1 ? 300 : 30 * 86400);
        if (($paid['error'] ?? null) === null) {
            $rewards[] = ['epoch' => $past, 'sol' => sol_sol((int) array_sum(array_map(fn($r) => (int) ($r['amount'] ?? 0), $paid['result'] ?? [])))];
        }
    }

    $votes = $count === 0 ? [] : ($rpc('getVoteAccounts', [['keepUnstakedDelinquents' => false]], TTL_VALIDATORS)['result'] ?? []);
    $live = array_column($votes['current'] ?? [], 'commission', 'votePubkey');
    $index = $count === 0 ? [] : ($sw !== null ? $sw() : validators_index());
    foreach ($shown as &$account) {
        $vote = $account['vote'];
        $account = [
            'sol' => sol_sol($account['lamports']), 'commission' => $live[$vote] ?? null, 'down' => $vote !== '' && $live !== [] && !isset($live[$vote]),
            'name' => (string) ($index[$vote]['name'] ?? ''), 'logo' => ($index[$vote]['image'] ?? '') !== '' ? '/explorer/logo/validator/' . rawurlencode($vote) : null,
        ] + array_diff_key($account, ['lamports' => 0]);
    }
    unset($account);
    $price = $count === 0 ? null : (api_prices([SOL_MINT], $prices)[SOL_MINT] ?? null);
    $body = ['epoch' => $epoch, 'sol' => sol_sol($total), 'usd' => api_usd($total / 1e9, $price), 'count' => $count, 'states' => (object) $states, 'accounts' => $shown, 'rewards' => $rewards];
    if ($now === null) {
        file_put_contents($file, json_encode($body));
    }
    return api_ok_body($body);
}
