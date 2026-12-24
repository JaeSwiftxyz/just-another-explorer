<?php
declare(strict_types=1);

/** Readable names, plain-English history lines and token safety checks. All from data, no model. */

const WSOL = 'So11111111111111111111111111111111111111112';
// below this a SOL change next to a token movement is just rent or fees
const SOL_DUST_LAMPORTS = 3000000;

/** @return array<string,string> address => name, only for addresses we can name */
function api_labels(array $addresses, ?callable $sw = null): array
{
    $validators = [];
    foreach ($sw !== null ? $sw() : validators_index() as $vote => $meta) {
        $name = trim(preg_replace('/[\p{C}\s]+/u', ' ', (string) ($meta['name'] ?? '')) ?? '');
        if ($name === '') {
            continue;
        }
        preg_match('/^.{0,40}/u', $name, $cut);
        $validators[(string) $vote] = $cut[0];
        if (($meta['identity'] ?? '') !== '') {
            $validators[$meta['identity']] = $cut[0];
        }
    }

    $out = [];
    foreach (array_unique($addresses) as $address) {
        $program = sol_program_name($address);
        $label = $program !== sol_short($address) ? $program : (token_meta($address)['symbol'] ?? $validators[$address] ?? '');
        if ($label !== '') {
            $out[$address] = $label;
        }
    }
    return $out;
}

/** What one transaction did to $address: [mint => amount] for it, plus everyone's SOL and token deltas. */
function wallet_deltas(array $raw, string $address): array
{
    $meta = $raw['result']['meta'] ?? [];
    $message = $raw['result']['transaction']['message'] ?? [];
    $keys = array_map(fn($k) => is_array($k) ? (string) ($k['pubkey'] ?? '') : (string) $k, $message['accountKeys'] ?? []);

    $deltas = []; // [owner][mint] => amount
    $sol = [];
    foreach ($keys as $i => $key) {
        $lamports = (int) ($meta['postBalances'][$i] ?? 0) - (int) ($meta['preBalances'][$i] ?? 0);
        // give the payer the fee back, so a fee alone is not "sent"
        $sol[$key] = $lamports + ($i === 0 ? (int) ($meta['fee'] ?? 0) : 0);
    }
    foreach (['preTokenBalances' => -1, 'postTokenBalances' => 1] as $field => $sign) {
        foreach (($meta[$field] ?? []) as $b) {
            $amount = (float) ($b['uiTokenAmount']['amount'] ?? 0) / (10 ** (int) ($b['uiTokenAmount']['decimals'] ?? 0));
            $owner = (string) ($b['owner'] ?? '');
            $mint = (string) ($b['mint'] ?? '');
            $deltas[$owner][$mint] = ($deltas[$owner][$mint] ?? 0.0) + $sign * $amount;
        }
    }

    $mine = array_filter($deltas[$address] ?? [], fn($d) => abs($d) > 1e-12);
    $lamports = $sol[$address] ?? 0;
    if ($lamports !== 0 && ($mine === [] || abs($lamports) >= SOL_DUST_LAMPORTS)) {
        $mine[WSOL] = ($mine[WSOL] ?? 0.0) + $lamports / 1e9;
    }

    return [$mine, $sol, $deltas];
}

/** One line about what a transaction did to $address. */
function history_summary(array $raw, string $address, array $names, callable $symbol): string
{
    if (($raw['result']['meta']['err'] ?? null) !== null) {
        return 'Failed transaction';
    }
    $message = $raw['result']['transaction']['message'] ?? [];
    [$mine, $sol, $deltas] = wallet_deltas($raw, $address);

    $amount = fn(float $v) => rtrim(rtrim(number_format(abs($v), 9, '.', ','), '0'), '.');
    $part = fn(string $mint, float $v) => $amount($v) . ' ' . ($mint === WSOL ? 'SOL' : $symbol($mint));
    $in = array_filter($mine, fn($d) => $d > 0);
    $out = array_filter($mine, fn($d) => $d < 0);
    $first = fn(array $list) => $part((string) array_key_first($list), (float) reset($list)) . (count($list) > 1 ? ' and ' . (count($list) - 1) . ' more' : '');

    if ($in !== [] && $out !== []) {
        return 'Swapped ' . $first($out) . ' for ' . $first($in);
    }
    if ($mine !== []) {
        $sending = $out !== [];
        $mint = (string) array_key_first($mine);
        $other = '';
        $best = 0.0;
        $pool = $mint === WSOL ? array_map(fn($l) => $l / 1e9, $sol) : array_map(fn($m) => $m[$mint] ?? 0.0, $deltas);
        foreach ($pool as $who => $delta) {
            $opposite = $sending ? $delta : -$delta;
            if ((string) $who !== $address && $opposite > $best) {
                $best = $opposite;
                $other = (string) $who;
            }
        }
        $suffix = $other === '' ? '' : ($sending ? ' to ' : ' from ') . ($names[$other] ?? sol_short($other));
        return ($sending ? 'Sent ' . $first($out) : 'Received ' . $first($in)) . $suffix;
    }
    foreach (($message['instructions'] ?? []) as $instruction) {
        $program = (string) ($instruction['programId'] ?? '');
        if ($program !== '' && $program !== 'ComputeBudget111111111111111111111111111111') {
            return 'Used ' . sol_program_name($program);
        }
    }
    return 'No balance change';
}

function api_history(string $id, string $ip, ?callable $rpc = null, ?callable $sw = null, ?callable $enhanced = null, ?callable $prices = null): array
{
    if ($limited = api_gate($ip)) {
        return $limited;
    }
    if (sol_detect($id)['type'] !== 'address' || !sol_base58($id)) {
        return api_error(400, 'unknown');
    }
    $rpc = api_rpc($rpc);
    $recent = $rpc('getSignaturesForAddress', [$id, ['limit' => 10]], TTL_RECENT);
    if (($recent['error'] ?? null) !== null) {
        return api_rpc_error($recent['error']);
    }

    // with a keyed node that parses history, one request describes most transactions; anything it cannot
    // describe falls back to the raw transaction, so the list never gets worse
    $enhanced ??= helius_key() !== '' ? fn(string $addr) => helius_get('https://api.helius.xyz/v0/addresses/' . rawurlencode($addr) . '/transactions?api-key=' . rawurlencode(helius_key()) . '&limit=25') : null;
    $summaries = [];
    $enhBySig = [];
    if ($enhanced !== null) {
        $parsed = $enhanced($id);
        if (is_array($parsed)) {
            $kinds = ['SWAP' => 'Swap', 'TRANSFER' => 'Transfer', 'STAKE' => 'Stake', 'UNSTAKE' => 'Unstake', 'TOKEN_MINT' => 'Token mint', 'NFT_SALE' => 'NFT sale', 'ADD_LIQUIDITY' => 'Added liquidity', 'REMOVE_LIQUIDITY' => 'Removed liquidity'];
            foreach ($parsed as $t) {
                $sig = (string) ($t['signature'] ?? '');
                if ($sig === '') {
                    continue;
                }
                $desc = trim((string) ($t['description'] ?? ''));
                $desc = (string) preg_replace_callback('/[1-9A-HJ-NP-Za-km-z]{32,44}/', fn($m) => sol_short($m[0]), $desc);
                $kind = $kinds[strtoupper((string) ($t['type'] ?? ''))] ?? '';
                $enhBySig[$sig] = $t;
                if ($desc !== '' || $kind !== '') {
                    $summaries[$sig] = $desc !== '' ? $desc : $kind;
                }
            }
        }
    }

    $need = [];
    foreach (($recent['result'] ?? []) as $entry) {
        $sig = (string) ($entry['signature'] ?? '');
        if ($sig !== '' && !isset($summaries[$sig])) {
            $need[] = $sig;
        }
    }
    $raws = [];
    $warnings = [];
    if ($need !== []) {
        foreach ($need as $signature) {
            $raw = $rpc('getTransaction', [$signature, ['maxSupportedTransactionVersion' => 1, 'encoding' => 'jsonParsed']], TTL_TX);
            if (($raw['error'] ?? null) !== null) {
                break; // the node is pushing back: show what we have
            }
            $raws[$signature] = $raw;
        }
        $owners = [];
        foreach ($raws as $raw) {
            foreach (($raw['result']['transaction']['message']['accountKeys'] ?? []) as $key) {
                $owners[] = is_array($key) ? (string) ($key['pubkey'] ?? '') : (string) $key;
            }
            foreach (($raw['result']['meta']['postTokenBalances'] ?? []) as $b) {
                $owners[] = (string) ($b['owner'] ?? '');
            }
        }
        $names = api_labels($owners, $sw);
        $symbol = fn(string $mint) => token_meta($mint)['symbol'] ?? 'tokens';
        foreach ($raws as $signature => $raw) {
            $summaries[$signature] = history_summary($raw, $id, $names, $symbol);
        }
        $warnings = scam_flags(array_values($raws), $id);
    }
    // perps trades get a badge, and closed 1000x trades their profit or loss from open to close
    $marks = [];
    $pnls = [];
    foreach (($recent['result'] ?? []) as $entry) {
        $sig = (string) ($entry['signature'] ?? '');
        if (!isset($summaries[$sig])) {
            continue;
        }
        $progs = array_map(fn($ix) => (string) ($ix['programId'] ?? ''), $enhBySig[$sig]['instructions'] ?? []);
        $isYolo = in_array(PERPS_1000X, $progs, true);
        if (!$isYolo && !in_array(PERPS_JUP, $progs, true)) {
            continue;
        }
        $raw = $raws[$sig] ?? $rpc('getTransaction', [$sig, ['maxSupportedTransactionVersion' => 1, 'encoding' => 'jsonParsed']], TTL_TX);
        $result = $raw['result'] ?? null;
        if (($raw['error'] ?? null) !== null || !is_array($result)) {
            continue;
        }
        $p = tx_perps($result['meta']['logMessages'] ?? []);
        $yolo = $isYolo || (($p['key'] ?? '') === '1000x');
        $marks[$sig] = $yolo ? '1000x' : 'Perps';
        if ($yolo && in_array($p['action'] ?? '', ['closed', 'liquidated'], true)) {
            $pnl = perps_1000x_pnl($result, $rpc, $prices);
            if ($pnl !== null) {
                $pnls[$sig] = $pnl;
            }
        }
    }
    return api_ok_body(['summaries' => (object) $summaries, 'warnings' => $warnings, 'marks' => (object) $marks, 'pnl' => (object) $pnls]);
}

/** $info is the parsed mint account. Null in, null out: no data must never read as safe. */
function token_safety(?array $info, bool $verified, ?array $jup): ?array
{
    if ($info === null) {
        return null;
    }
    $checks = [];
    $add = function (string $level, string $label) use (&$checks): void {
        $checks[] = ['level' => $level, 'label' => $label];
    };
    ($info['mintAuthority'] ?? null) === null ? $add('ok', 'Supply is fixed: no one can mint more') : $add('warn', 'More can be minted');
    ($info['freezeAuthority'] ?? null) === null ? $add('ok', 'Accounts cannot be frozen') : $add('warn', 'Your tokens can be frozen');
    foreach (($info['extensions'] ?? []) as $extension) {
        $state = $extension['state'] ?? [];
        switch ($extension['extension'] ?? '') {
            case 'permanentDelegate':
                if (($state['delegate'] ?? null) !== null) {
                    $add('bad', 'An authority can move or burn anyone’s tokens');
                }
                break;
            case 'transferFeeConfig':
                $bps = (int) ($state['newerTransferFee']['transferFeeBasisPoints'] ?? 0);
                $add($bps > 0 ? 'warn' : 'info', $bps > 0 ? 'Transfers charge a ' . ($bps / 100) . '% fee' : 'A transfer fee can be switched on');
                break;
            case 'transferHook':
                if (($state['programId'] ?? null) !== null) {
                    $add('warn', 'Every transfer runs extra program code');
                }
                break;
            case 'nonTransferable':
                $add('bad', 'Cannot be transferred');
                break;
            case 'defaultAccountState':
                if (($state['accountState'] ?? '') === 'frozen') {
                    $add('bad', 'New accounts start frozen');
                }
                break;
        }
    }
    $verified ? $add('ok', 'On Jupiter’s verified list') : $add('warn', 'Not on the verified list');
    $top = $jup['audit']['topHoldersPercentage'] ?? null;
    return [
        'checks' => $checks,
        'top_holders_pct' => is_numeric($top) ? round((float) $top, 1) : null,
        'first_pool_at' => $jup['firstPool']['createdAt'] ?? null,
    ];
}
