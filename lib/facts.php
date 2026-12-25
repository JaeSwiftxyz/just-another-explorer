<?php
declare(strict_types=1);

/**
 * Raw RPC results -> one small structure the page and the sentence both use.
 * Nothing here invents a fact: if a field is absent it stays empty.
 */

function sol_decimal(float $value, int $decimals): string
{
    if ($decimals <= 0) {
        return sprintf('%.0f', $value);
    }
    $formatted = number_format($value, $decimals, '.', '');
    $formatted = rtrim(rtrim($formatted, '0'), '.');
    return $formatted === '-0' || $formatted === '' ? '0' : $formatted;
}

/** Exact decimal shift of an integer amount string, so no float ever eats a digit. */
function sol_shift(string $amount, int $decimals): string
{
    $negative = str_starts_with($amount, '-');
    $amount = ltrim($amount, '+-');
    $amount = ltrim($amount, '0');
    $amount = $amount === '' ? '0' : $amount;
    if ($decimals > 0) {
        $amount = str_pad($amount, $decimals + 1, '0', STR_PAD_LEFT);
        $whole = substr($amount, 0, -$decimals);
        $fraction = rtrim(substr($amount, -$decimals), '0');
        $out = $whole . ($fraction === '' ? '' : '.' . $fraction);
    } else {
        $out = $amount;
    }
    if ($out === '' || $out === '0') {
        $out = '0';
        $negative = false;
    }
    return ($negative ? '-' : '') . $out;
}

function tx_error_string(mixed $err): string
{
    if (is_array($err)) {
        $json = json_encode($err);
        if (preg_match('/"Custom":(\d+)/', (string) $json, $match)) {
            return 'custom program error #' . $match[1];
        }
        if (preg_match('/"(\w+Error)"/', (string) $json, $match)) {
            return $match[1];
        }
        return substr((string) $json, 0, 120);
    }
    return substr((string) $err, 0, 120);
}

function tx_facts(array $raw): array
{
    $result = $raw['result'] ?? null;
    if (!is_array($result) || !isset($result['transaction'])) {
        return ['ok' => false, 'reason' => 'not-found'];
    }

    $meta = $result['meta'] ?? [];
    $message = $result['transaction']['message'] ?? [];
    $err = $meta['err'] ?? null;

    $signers = [];
    $signerIndexes = [];
    $requiredSignatures = (int) ($message['header']['numRequiredSignatures'] ?? 0);
    $keyList = $message['accountKeys'] ?? [];
    foreach ($keyList as $index => $key) {
        if (is_array($key) && ($key['signer'] ?? false)) {
            $signers[] = $key['pubkey'];
            $signerIndexes[] = $index;
        }
    }
    if ($signerIndexes === []) {
        $fallback = $requiredSignatures > 0 ? min($requiredSignatures, 1) : 1;
        for ($i = 0; $i < $fallback; $i++) {
            if (isset($keyList[$i])) {
                $signerIndexes[] = $i;
                $signers[] = is_array($keyList[$i]) ? ($keyList[$i]['pubkey'] ?? '') : (string) $keyList[$i];
            }
        }
    }

    $accounts = [];
    foreach ($keyList as $key) {
        $accounts[] = is_array($key) ? (string) ($key['pubkey'] ?? '') : (string) $key;
    }

    $instructions = [];
    foreach (($message['instructions'] ?? []) as $instruction) {
        $programId = $instruction['programId'] ?? '';
        $instructions[] = [
            'program' => sol_program_name($programId),
            'program_id' => $programId,
            'type' => $instruction['parsed']['type'] ?? '',
            'data' => substr((string) ($instruction['data'] ?? ''), 0, 160),
        ];
    }

    $solMoves = [];
    $pre = $meta['preBalances'] ?? [];
    $post = $meta['postBalances'] ?? [];
    foreach ($signerIndexes as $index) {
        $delta = (int) ($post[$index] ?? 0) - (int) ($pre[$index] ?? 0);
        if ($delta !== 0) {
            $solMoves[] = [
                'account' => $message['accountKeys'][$index]['pubkey'] ?? '',
                'amount' => sol_sol(abs($delta)),
                'direction' => $delta < 0 ? 'out' : 'in',
            ];
        }
    }

    $tokenMoves = [];
    $balances = [];
    foreach (['preTokenBalances' => -1, 'postTokenBalances' => 1] as $field => $sign) {
        foreach (($meta[$field] ?? []) as $balance) {
            $owner = $balance['owner'] ?? '';
            $mint = $balance['mint'] ?? '';
            $decimals = (int) ($balance['uiTokenAmount']['decimals'] ?? 0);
            $key = $owner . '|' . $mint;
            if (!isset($balances[$key])) {
                $balances[$key] = ['delta' => 0.0, 'decimals' => $decimals, 'mint' => $mint, 'owner' => $owner];
            }
            $amount = (float) ($balance['uiTokenAmount']['amount'] ?? 0) / (10 ** $decimals);
            $balances[$key]['delta'] += $sign * $amount;
            $balances[$key]['raw'] = ($balances[$key]['raw'] ?? 0) + $sign * (int) ($balance['uiTokenAmount']['amount'] ?? 0);
        }
    }
    foreach ($balances as $balance) {
        if (abs($balance['delta']) > 0) {
            $tokenMoves[] = [
                'mint' => $balance['mint'],
                'owner' => $balance['owner'],
                'amount' => sol_shift((string) abs((int) ($balance['raw'] ?? 0)), $balance['decimals']),
                'direction' => $balance['delta'] < 0 ? 'out' : 'in',
            ];
        }
    }

    return [
        'ok' => true,
        'fee' => sol_sol((int) ($meta['fee'] ?? 0)),
        'slot' => (int) ($result['slot'] ?? 0),
        'time' => $result['blockTime'] ?? null,
        'success' => $err === null,
        'error' => $err === null ? null : tx_error_string($err),
        'signers' => $signers,
        'fee_payer' => $accounts[0] ?? null,
        'signatures_required' => max($requiredSignatures, count($signers)),
        'left_lamports' => $signerIndexes === [] ? null : (int) ($post[$signerIndexes[0]] ?? 0),
        'compute_units' => isset($meta['computeUnitsConsumed']) ? (int) $meta['computeUnitsConsumed'] : null,
        'accounts' => array_slice($accounts, 0, 30),
        'instructions' => $instructions,
        'why' => why_failed($err, $meta['logMessages'] ?? []),
        'warnings' => scam_flags([$raw]),
        'flows' => tx_flows($raw),
        'story' => tx_story($raw),
        'perps' => tx_perps($meta['logMessages'] ?? []),
        'sol_moves' => $solMoves,
        'token_moves' => $tokenMoves,
        'log_tail' => array_slice($meta['logMessages'] ?? [], -4),
    ];
}

function wallet_facts(array $account, array $tokens, int $limit = 50): array
{
    $value = $account['result']['value'] ?? null;
    $holdings = [];
    $count = 0;
    foreach (($tokens['result']['value'] ?? []) as $token) {
        $info = $token['account']['data']['parsed']['info'] ?? [];
        $tokenAmount = $info['tokenAmount'] ?? [];
        $decimals = (int) ($tokenAmount['decimals'] ?? 0);
        $rawAmount = (string) ($tokenAmount['amount'] ?? '0');
        $amount = (float) $rawAmount / (10 ** $decimals);
        if ($amount <= 0) {
            continue;
        }
        $count++;
        $holdings[] = [
            'mint' => $info['mint'] ?? '',
            'amount' => $amount,
            'display' => sol_shift($rawAmount, $decimals),
            'decimals' => $decimals,
        ];
    }
    usort($holdings, fn($a, $b) => $b['amount'] <=> $a['amount']);

    return [
        'sol' => sol_sol((int) ($value['lamports'] ?? 0)),
        'owner' => $value['owner'] ?? '',
        'executable' => (bool) ($value['executable'] ?? false),
        'data_len' => (int) ($value['space'] ?? 0),
        'holdings' => array_slice($holdings, 0, $limit),
        'holding_count' => $count,
    ];
}

function block_facts(array $raw, ?int $slot = null): array
{
    $result = $raw['result'] ?? null;
    if (!is_array($result)) {
        return ['ok' => false, 'reason' => 'skipped'];
    }
    $signatures = $result['signatures'] ?? [];
    $rewards = 0;
    foreach (($result['rewards'] ?? []) as $reward) {
        $rewards += (int) ($reward['lamports'] ?? 0);
    }
    $resolvedSlot = $slot ?? ((int) ($result['parentSlot'] ?? 0) + 1);
    return [
        'ok' => true,
        'slot' => $resolvedSlot,
        'height' => (int) ($result['blockHeight'] ?? 0),
        'time' => $result['blockTime'] ?? null,
        'hash' => $result['blockhash'] ?? '',
        'parent' => (int) ($result['parentSlot'] ?? 0),
        'prev_slot' => (int) ($result['parentSlot'] ?? 0),
        'next_slot' => $resolvedSlot + 1,
        'tx_count' => count($signatures),
        'signatures' => array_slice($signatures, 0, 20),
        'rewards' => sol_sol($rewards),
    ];
}
