<?php
declare(strict_types=1);

/** Failure reasons, scam signs, past prices, holder spread and the 30-day recap. All from data, no model. */

const MEMO_PROGRAMS = ['MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr', 'Memo1UhkJRfHyvLMcVucJwxXeuD728EqVDDwQDxFMNo'];
const COMPUTE_PROGRAM = 'ComputeBudget111111111111111111111111111111';
const SYSTEM_PROGRAM = '11111111111111111111111111111111';
const DUST_LAMPORTS = 100000;
const RECAP_SAMPLE = 40;
const RECAP_SECONDS = 20;
const TRAIL_SAMPLE = 10;
const TRAIL_SECONDS = 12;
const STORY_PAGES = 10;
const STORY_SECONDS = 18;
const STORY_SAMPLE = 24;

/** @return array{title:string,detail:string,tip:string}|null */
function why_failed(mixed $err, array $logs): ?array
{
    if ($err === null) {
        return null;
    }
    $text = implode("\n", array_map('strval', $logs));
    $error = (string) json_encode($err);
    $code = preg_match('/"Custom":(\d+)/', $error, $m) ? (int) $m[1] : null;
    // the first "failed" line is the innermost program, the one that actually refused
    $program = preg_match('/^Program (\S+) failed/m', $text, $m) ? $m[1] : '';
    $why = fn(string $title, string $detail, string $tip) => ['title' => $title, 'detail' => $detail, 'tip' => $tip];

    if (str_contains($error, 'InsufficientFundsForFee') || $err === 'AccountNotFound') {
        return $why('Not enough SOL for the fee', 'The paying wallet could not cover the network fee.', 'Add a little SOL to the wallet and try again.');
    }
    if (str_contains($error, 'InsufficientFundsForRent')) {
        return $why('Not enough SOL left for rent', 'It would have left an account below the minimum SOL Solana requires to keep it open.', 'Keep about 0.01 SOL spare and try again.');
    }
    if (str_contains($text, 'exceeded CUs meter') || str_contains($error, 'ComputationalBudgetExceeded')) {
        return $why('Ran out of compute', 'The transaction needed more processing than it asked for.', 'Retry from the app; it can request a higher limit.');
    }
    if (preg_match('/slippage|TooLittleOutputReceived|AmountOutBelowMinimum|TooMuchSolRequired|TooLittleSolReceived|too much SOL required|too little SOL received/i', $text)
        || ($code === 6001 && str_starts_with($program, 'JUP6'))) {
        return $why('Price moved too far', 'The price changed between signing and execution by more than the allowed slippage, so the swap was cancelled.', 'Try again, or raise slippage slightly if the token is volatile.');
    }
    if (preg_match('/insufficient lamports (\d+), need (\d+)/', $text, $m)) {
        return $why('Not enough SOL', 'The wallet had ' . sol_shift($m[1], 9) . ' SOL and needed ' . sol_shift($m[2], 9) . ' SOL for that step.', 'Add SOL or lower the amount.');
    }
    if (preg_match('/insufficient funds/i', $text)) {
        return $why('Not enough balance', 'The wallet held less of a token than the transaction tried to move.', 'Check the balance and lower the amount.');
    }
    if (preg_match('/account is frozen|AccountFrozen/i', $text)) {
        return $why('Token account frozen', 'The token’s issuer has frozen this account.', 'Only the issuer can unfreeze it. Be wary of this token.');
    }
    if (str_contains($text, 'already in use')) {
        return $why('Account already exists', 'It tried to create an account that was already there, often because it had already run once.', 'Check whether an earlier attempt succeeded.');
    }
    $name = $program === '' ? 'The program' : sol_program_name($program);
    // program messages are whatever the program chose to log, so they are quoted, not adopted
    if (preg_match('/Error Message: ([^\n]{1,160})/', $text, $m) || preg_match('/^Program log: Error: ([^\n]{1,160})/m', $text, $m)) {
        return $why('The program refused', $name . ' said: “' . rtrim($m[1], '. ') . '”.', 'Retry from the app you used, or check its conditions.');
    }
    $reason = $code === null ? 'the error ' . tx_error_string($err) : 'error code ' . $code;
    return $why('The program refused', $name . ' rejected it with ' . $reason . ' and did not say why in words.', 'Retry from the app you used.');
}

/** The tick list under the short line: what the data confirms, what it flags, and what it cannot say. */
function tx_checks(array $facts, array $names, array $prices, array $mints): array
{
    $out = [];
    $solPrice = $prices[SOL_MINT] ?? null;
    $feeUsd = $solPrice === null ? '' : ((float) $facts['fee'] * $solPrice < 0.01 ? ' (<$0.01)' : ' (≈ ' . number_format((float) $facts['fee'] * $solPrice, 2) . ' USD)');
    if (!$facts['success']) {
        $why = $facts['why'] ?? null;
        $out[] = ['level' => 'bad', 'title' => "It didn't go through", 'detail' => ($why ? $why['title'] . '. ' . $why['detail'] . ' ' : '') . 'Nothing changed except the fee. What to try: ' . ($why['tip'] ?? 'retry from the app you used.')];
        $out[] = ['level' => 'info', 'title' => 'Fee paid', 'detail' => 'You signed, so ' . $facts['fee'] . ' SOL' . $feeUsd . ' was charged for trying.'];
    } else {
        $out[] = ['level' => 'ok', 'title' => 'Transaction succeeded', 'detail' => 'The network accepted it and its changes took effect.'];
        $out[] = ['level' => 'ok', 'title' => 'Fee paid', 'detail' => $facts['fee'] . ' SOL' . $feeUsd];
    }

    if (!empty($facts['perps'])) {
        $p = $facts['perps'];
        $titles = ['opened' => ['Opened a perps trade', 'opened a leveraged position'], 'closed' => ['Closed a perps trade', 'closed a leveraged position'], 'liquidated' => ['Liquidated a perps position', 'liquidated a leveraged position'], 'trigger' => ['Perps trigger order', 'set a trigger order on a position']];
        [$title, $verb] = $titles[$p['action']] ?? ['Perps trade', 'traded a leveraged position'];
        $out[] = ['level' => 'info', 'title' => $title, 'detail' => "This transaction {$verb} on {$p['venue']}, a leveraged bet rather than a spot swap."];
        if (isset($p['pnl']['usd'])) {
            $gain = (float) $p['pnl']['usd'];
            $sign = $gain >= 0 ? '+' : '−';
            $pct = $p['pnl']['pct'] ?? null;
            $out[] = ['level' => $gain >= 0 ? 'ok' : 'warn', 'title' => $gain >= 0 ? 'Profit on this trade' : 'Loss on this trade', 'detail' => $sign . '$' . number_format(abs($gain), 2) . ($pct !== null ? ' (' . $sign . abs((float) $pct) . '%)' : '') . ' from opening to closing the position.'];
        }
    }

    $moved = count($facts['sol_moves']) + count($facts['token_moves']);
    if ($facts['success']) {
        if ($moved > 0) {
            $out[] = ['level' => 'ok', 'title' => 'Money moved', 'detail' => 'Every balance change was worked out from before-and-after balances on chain.'];
        }
        $verified = array_filter($facts['token_moves'], fn($m) => $m['token']['known'] !== true);
        if ($verified === []) {
            $out[] = ['level' => 'ok', 'title' => 'Tokens accounted for', 'detail' => 'Every token here is on the verified list.'];
        } else {
            $out[] = ['level' => 'warn', 'title' => 'Unverified token', 'detail' => 'A token here is not on the verified list. Anyone can create a token with any name.'];
        }
        $signers = $facts['signers'];
        $required = max(1, (int) ($facts['signatures_required'] ?? 0));
        $out[] = ['level' => 'ok', 'title' => $required > 1 ? 'Signed by its wallets' : 'Signed by its wallet', 'detail' => $required > 1 ? $required . ' wallets had to sign it, and the signatures are valid.' : 'The transaction carries a valid signature from it.'];
        $left = $facts['left_lamports'] ?? null;
        if ($left !== null && $signers !== []) {
            $signer = $signers[0];
            if ($left < SOL_DUST_LAMPORTS && $left < (int) ($facts['rent_min_lamports'] ?? 0)) {
                $out[] = ['level' => 'warn', 'title' => 'SOL left for fees', 'detail' => 'Only ' . sol_sol($left) . ' SOL is left in the payer. Add a little SOL before the next transaction.'];
            } else {
                $out[] = ['level' => 'ok', 'title' => 'SOL left for fees', 'detail' => 'The payer still holds ' . sol_sol($left) . ' SOL.'];
            }
        }
        $unnamed = array_filter($facts['instructions'], fn($i) => !in_array($i['program'], ['Compute Budget', 'System Program', 'Associated Token', 'SPL Token', 'Token-2022'], true) && strlen($i['program']) <= 12);
        if ($unnamed !== []) {
            $out[] = ['level' => 'info', 'title' => 'Unnamed program', 'detail' => 'It ran code from a program the explorer cannot name, so it cannot say which app or service handled it.'];
        }
    }
    foreach ($facts['warnings'] ?? [] as $w) {
        if ($w['title'] !== 'Unverified token') {
            $out[] = ['level' => 'warn', 'title' => $w['title'], 'detail' => $w['detail']];
        }
    }
    return $out;
}

/** A short line when no writer is available: only what the flows say. */
function gist_fallback(array $facts, array $checks): string
{
    if (!($facts['success'] ?? false)) {
        return 'This transaction failed. Here is why.';
    }
    $flows = $facts['flows'] ?? [];
    $sym = fn($f) => $f['mint'] === SOL_MINT ? 'SOL' : ((($f['token']['symbol'] ?? '') ?: 'tokens'));
    if (count($flows) === 2 && $flows[0]['from'] === $flows[1]['to']) {
        return 'A wallet swapped ' . $sym($flows[0]) . ' for ' . $sym($flows[1]) . '.';
    }
    if ($flows !== []) {
        return count($flows) === 1 ? 'A wallet sent ' . $sym($flows[0]) . ' to another account.' : 'A wallet moved ' . $sym($flows[0]) . ' and other tokens.';
    }
    return 'A Solana transaction with no money movement.';
}

/** Signs worth a second look. $viewer limits them to things aimed at that wallet. */
function scam_flags(array $raws, ?string $viewer = null): array
{
    $flags = [];
    $seen = [];
    foreach ($raws as $raw) {
        $message = $raw['result']['transaction']['message'] ?? [];
        $signers = [];
        foreach (($message['accountKeys'] ?? []) as $key) {
            $address = is_array($key) ? (string) ($key['pubkey'] ?? '') : (string) $key;
            $seen[$address] = true;
            if (is_array($key) && ($key['signer'] ?? false)) {
                $signers[] = $address;
            }
        }
        foreach (['preTokenBalances', 'postTokenBalances'] as $field) {
            foreach (($raw['result']['meta'][$field] ?? []) as $balance) {
                $seen[(string) ($balance['owner'] ?? '')] = true;
            }
        }
        $instructions = $message['instructions'] ?? [];
        // only a plain send can be dust: swaps and tips move tiny amounts all the time
        $plain = array_filter($instructions, fn($i) => !in_array($i['programId'] ?? '', [SYSTEM_PROGRAM, COMPUTE_PROGRAM, ...MEMO_PROGRAMS], true)) === [];
        foreach ($instructions as $instruction) {
            $program = $instruction['programId'] ?? '';
            $parsed = $instruction['parsed'] ?? null;
            if ($plain && $program === SYSTEM_PROGRAM && ($parsed['type'] ?? '') === 'transfer') {
                $info = $parsed['info'] ?? [];
                $lamports = (int) ($info['lamports'] ?? 0);
                $from = $info['source'] ?? '';
                $to = $info['destination'] ?? '';
                if ($lamports > 0 && $lamports < DUST_LAMPORTS && $from !== $to && ($viewer === null || ($to === $viewer && $from !== $viewer))) {
                    $flags['dust'] = ['title' => 'Tiny transfer (dust)', 'detail' => 'Scammers send specks of SOL so their address shows up in your history. Never copy an address from history.'];
                }
            }
            if (in_array($program, MEMO_PROGRAMS, true) && is_string($parsed)
                && ($viewer === null || !in_array($viewer, $signers, true))
                && preg_match('#https?://|www\.|\b[a-z0-9-]+\.(com|io|xyz|app|net|org|gg|site|top)\b#i', $parsed)) {
                $flags['memo'] = ['title' => 'Link in a memo', 'detail' => 'Unsolicited links sent on-chain are usually phishing. Do not visit it or connect a wallet there.'];
            }
        }
    }
    $groups = [];
    foreach (array_keys($seen) as $address) {
        $address = (string) $address;
        // the wallet being viewed gets its own warning at the top of its page
        if ($address !== $viewer && ($risk = known_risk($address)) !== null) {
            $flags[$risk['title']] ??= $risk;
        }
        // Solana's own sysvar accounts all start and end the same
        if (strlen($address) >= 32 && !(str_starts_with($address, 'Sysvar') && str_ends_with($address, '1111111'))) {
            $groups[substr($address, 0, 3) . substr($address, -3)][] = $address;
        }
    }
    foreach ($groups as $group) {
        if (count($group) > 1) {
            $flags['lookalike'] = ['title' => 'Look-alike addresses', 'detail' => 'Two different addresses here start and end the same. Compare every character before sending.', 'addresses' => array_slice($group, 0, 2)];
            break;
        }
    }
    return array_values($flags);
}

/** Who sent what to whom, worked out from balance changes: biggest sender pays biggest receiver. */
function tx_flows(array $raw): array
{
    $meta = $raw['result']['meta'] ?? [];
    if (($meta['err'] ?? null) !== null) {
        return [];
    }
    $keys = array_map(fn($k) => is_array($k) ? (string) ($k['pubkey'] ?? '') : (string) $k, $raw['result']['transaction']['message']['accountKeys'] ?? []);
    [, $sol, $deltas] = wallet_deltas($raw, '');
    $net = [];
    foreach ($deltas as $owner => $mints) {
        foreach ($mints as $mint => $amount) {
            $net[$mint][$owner] = $amount;
        }
    }
    // token accounts only hold rent in SOL; their wrapped SOL is already counted under the owner
    $tokenAccounts = [];
    foreach (array_merge($meta['preTokenBalances'] ?? [], $meta['postTokenBalances'] ?? []) as $b) {
        $tokenAccounts[$keys[$b['accountIndex'] ?? -1] ?? ''] = true;
    }
    foreach ($sol as $key => $lamports) {
        if (!isset($tokenAccounts[$key])) {
            $net[WSOL][$key] = ($net[WSOL][$key] ?? 0.0) + $lamports / 1e9;
        }
    }

    $flows = [];
    foreach ($net as $mint => $owners) {
        $out = array_map('abs', array_filter($owners, fn($a) => $a < -1e-12));
        $in = array_filter($owners, fn($a) => $a > 1e-12);
        arsort($out);
        arsort($in);
        while ($out !== [] && $in !== []) {
            $from = array_key_first($out);
            $to = array_key_first($in);
            $amount = min($out[$from], $in[$to]);
            $flows[] = ['from' => (string) $from, 'to' => (string) $to, 'mint' => (string) $mint, 'value' => $amount];
            $out[$from] -= $amount;
            $in[$to] -= $amount;
            if ($out[$from] <= 1e-9) {
                unset($out[$from]);
            }
            if ($in[$to] <= 1e-9) {
                unset($in[$to]);
            }
        }
    }
    // specks of SOL are rent and tips; show them only when nothing bigger moved
    $real = array_filter($flows, fn($f) => $f['mint'] !== WSOL || $f['value'] >= SOL_DUST_LAMPORTS / 1e9);
    $signer = $keys[0] ?? '';
    $flows = array_values($real === [] ? $flows : $real);
    // what the signer paid reads first, then what came back
    $rank = fn($f) => $f['from'] === $signer ? 0 : ($f['to'] === $signer ? 1 : 2);
    usort($flows, fn($a, $b) => $rank($a) <=> $rank($b));
    return array_map(
        fn($f) => ['from' => $f['from'], 'to' => $f['to'], 'mint' => $f['mint'], 'amount' => sol_decimal($f['value'], 9)],
        array_slice($flows, 0, 12)
    );
}

/** The steps of a successful transaction that touch the signer: each parsed SOL or token transfer, in order. */
function tx_story(array $raw): array
{
    $result = $raw['result'] ?? null;
    $meta = $result['meta'] ?? [];
    if (!is_array($result) || ($meta['err'] ?? null) !== null) {
        return [];
    }
    $message = $result['transaction']['message'] ?? [];
    $keys = [];
    foreach ($message['accountKeys'] ?? [] as $k) {
        $keys[] = is_array($k) ? (string) ($k['pubkey'] ?? '') : (string) $k;
    }
    $signer = $keys[0] ?? '';
    if ($signer === '') {
        return [];
    }
    // which token each account holds and who owns it, from the transaction's own balance records
    $accounts = [];
    foreach (['preTokenBalances', 'postTokenBalances'] as $field) {
        foreach ($meta[$field] ?? [] as $b) {
            if (isset($b['accountIndex'], $b['mint'], $keys[$b['accountIndex']])) {
                $accounts[$keys[$b['accountIndex']]] = ['mint' => (string) $b['mint'], 'owner' => (string) ($b['owner'] ?? ''), 'decimals' => (int) ($b['uiTokenAmount']['decimals'] ?? 0)];
            }
        }
    }
    $owner = fn(string $address) => $address === $signer ? $signer : ($accounts[$address]['owner'] ?? $address);
    $mintOf = function (array $info) use ($accounts): string {
        if (($info['mint'] ?? '') !== '') {
            return (string) $info['mint'];
        }
        return (string) ($accounts[(string) ($info['source'] ?? $info['destination'] ?? '')]['mint'] ?? '');
    };
    $steps = [];
    $add = function (array $ix, string $program) use (&$steps, $signer, $owner, $mintOf, $accounts): void {
        $parsed = $ix['parsed'] ?? null;
        $type = is_array($parsed) ? (string) ($parsed['type'] ?? '') : '';
        $info = is_array($parsed) ? ($parsed['info'] ?? []) : [];
        if ($type === 'transfer' && ($ix['programId'] ?? '') === SYSTEM_PROGRAM) {
            $amount = sol_sol((int) ($info['lamports'] ?? 0));
            $mint = SOL_MINT;
            $from = (string) ($info['source'] ?? '');
            $to = (string) ($info['destination'] ?? '');
        } elseif (in_array($type, ['transfer', 'transferChecked'], true) && in_array($ix['programId'] ?? '', ['TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA', 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb'], true)) {
            $amounts = $info['tokenAmount'] ?? $info;
            $tokenAccount = (string) ($info['destination'] ?? $info['source'] ?? '');
            $decimals = (int) ($amounts['decimals'] ?? $accounts[$tokenAccount]['decimals'] ?? 0);
            $amount = sol_shift((string) ($amounts['amount'] ?? '0'), $decimals);
            $mint = $mintOf($info);
            $from = (string) ($info['authority'] ?? '');
            $to = $owner((string) ($info['destination'] ?? ''));
        } else {
            return;
        }
        $fromOwner = $from === $signer ? $signer : ($accounts[$from]['owner'] ?? $from);
        if ($to !== $signer && isset($accounts[$to])) {
            $to = $accounts[$to]['owner'];
        }
        $direction = $fromOwner === $signer && $to !== $signer ? 'out' : ($to === $signer && $fromOwner !== $signer ? 'in' : null);
        if ($direction === null || $mint === '' || (float) $amount <= 0) {
            return;
        }
        $steps[] = ['mint' => $mint, 'amount' => $amount, 'direction' => $direction, 'counterparty' => $direction === 'out' ? $to : $fromOwner, 'program' => $program];
    };
    $inner = [];
    foreach ($meta['innerInstructions'] ?? [] as $group) {
        $inner[(int) ($group['index'] ?? -1)] = $group['instructions'] ?? [];
    }
    foreach ($message['instructions'] ?? [] as $i => $ix) {
        $program = sol_program_name((string) ($ix['programId'] ?? ''));
        foreach ($inner[$i] ?? [] as $sub) {
            $add($sub, $program);
        }
        $add($ix, $program);
    }
    // fee-sized SOL moves are noise next to real transfers
    $real = array_values(array_filter($steps, fn($s) => $s['mint'] !== SOL_MINT || (float) $s['amount'] >= SOL_DUST_LAMPORTS / 1e9));
    $steps = array_slice($real === [] ? $steps : $real, 0, 8);
    foreach ($steps as &$s) {
        $s['symbol'] = $s['mint'] === SOL_MINT ? 'SOL' : (token_meta($s['mint'])['symbol'] ?? 'tokens');
    }
    return $steps;
}

/**
 * A wallet's story: how old it is and how much it has done (from its full transaction list, up to a cap),
 * plus what it did in its newest few transactions (fees, swaps, biggest receipts and sends, favourite app).
 */
function api_story(string $id, string $ip, ?callable $rpc = null, ?callable $prices = null, ?callable $sw = null, ?int $now = null): array
{
    if (sol_detect($id)['type'] !== 'address' || !sol_base58($id)) {
        return api_error(400, 'unknown');
    }
    $file = rpc_cache_dir() . '/story-' . sha1($id) . '.json';
    if ($now === null && is_file($file) && time() - (int) filemtime($file) < 21600) {
        $saved = json_decode((string) file_get_contents($file), true);
        if (is_array($saved)) {
            return api_ok_body($saved);
        }
    }
    if (!limits_take('story', $ip)['allowed']) {
        return api_error(429, 'rate-limited');
    }
    $rpc = api_rpc($rpc);
    $deadline = microtime(true) + STORY_SECONDS;
    $scanned = $failed = 0;
    $oldest = $latest = null;
    $complete = false;
    $pages = 0;
    $before = null;
    $first = [];
    $days = [];
    $firstSig = $lastSig = null;
    while ($pages < STORY_PAGES && microtime(true) < $deadline) {
        $params = ['limit' => 1000];
        if ($before !== null) {
            $params['before'] = $before;
        }
        $res = $rpc('getSignaturesForAddress', [$id, $params], 3600);
        if (($res['error'] ?? null) !== null) {
            if ($scanned === 0) {
                return api_rpc_error($res['error']);
            }
            break;
        }
        $entries = $res['result'] ?? [];
        $pages++;
        if ($pages === 1) {
            $first = $entries;
            $lastSig = (string) ($entries[0]['signature'] ?? '');
        }
        foreach ($entries as $e) {
            $scanned++;
            if (($e['err'] ?? null) !== null) {
                $failed++;
            }
            $t = isset($e['blockTime']) ? (int) $e['blockTime'] : null;
            if ($t !== null) {
                $oldest = $oldest === null ? $t : min($oldest, $t);
                $latest = $latest === null ? $t : max($latest, $t);
                $day = gmdate('Y-m-d', $t);
                $days[$day] = ($days[$day] ?? 0) + 1;
            }
            if (($e['signature'] ?? '') !== '') {
                $firstSig = (string) $e['signature'];
            }
        }
        if (count($entries) < 1000) {
            $complete = true;
            break;
        }
        $before = (string) (end($entries)['signature'] ?? '');
        if ($before === '') {
            break;
        }
    }
    arsort($days);
    $busiest = $days === [] ? null : ['date' => (string) array_key_first($days), 'count' => (int) reset($days)];

    // what it has been doing, from its newest transactions only
    $raws = wallet_raws($first, STORY_SAMPLE, max(2, (int) ceil($deadline - microtime(true))), $rpc);
    $fees = 0;
    $swaps = 0;
    $programs = [];
    $moves = [];
    foreach ($raws as $signature => $raw) {
        $meta = $raw['result']['meta'] ?? [];
        if (($meta['err'] ?? null) !== null) {
            continue;
        }
        $message = $raw['result']['transaction']['message'] ?? [];
        $payer = $message['accountKeys'][0] ?? '';
        $payer = is_array($payer) ? (string) ($payer['pubkey'] ?? '') : (string) $payer;
        if ($payer === $id) {
            $fees += (int) ($meta['fee'] ?? 0);
        }
        foreach (array_unique(array_column($message['instructions'] ?? [], 'programId')) as $program) {
            $name = sol_program_name($program);
            if (!in_array($program, [SYSTEM_PROGRAM, COMPUTE_PROGRAM, ...MEMO_PROGRAMS], true) && $name !== sol_short($program) && !preg_match('/token/i', $name)) {
                $programs[$name] = ($programs[$name] ?? 0) + 1;
            }
        }
        [$mine] = wallet_deltas($raw, $id);
        if (array_filter($mine, fn($d) => $d > 1e-9) !== [] && array_filter($mine, fn($d) => $d < -1e-9) !== []) {
            $swaps++;
        }
        foreach ($mine as $mint => $delta) {
            if (abs($delta) > 1e-9 && ((string) $mint === WSOL || token_meta((string) $mint) !== null)) {
                $moves[] = ['mint' => (string) $mint, 'delta' => (float) $delta, 'signature' => (string) $signature, 'time' => $raw['result']['blockTime'] ?? null];
            }
        }
    }
    $mints = array_values(array_unique(array_merge([SOL_MINT], array_column($moves, 'mint'))));
    $priceMap = api_prices($mints, $prices);
    $symbol = fn(string $mint) => $mint === WSOL ? 'SOL' : (token_meta($mint)['symbol'] ?? 'tokens');
    $tokens = [];
    $biggest = $biggestOut = null;
    foreach ($moves as $move) {
        $tokens[$move['mint']] = true;
        $usd = api_usd(abs($move['delta']), $priceMap[$move['mint']] ?? null);
        $candidate = ['amount' => trim(rtrim(rtrim(number_format(abs($move['delta']), 9, '.', ''), '0'), '.')), 'symbol' => $symbol($move['mint']), 'usd' => $usd, 'signature' => $move['signature'], 'time' => $move['time']];
        if ($move['delta'] > 0) {
            if ($biggest === null || ($usd ?? -1) > ($biggest['usd'] ?? -1)) {
                $biggest = $candidate;
            }
        } elseif ($biggestOut === null || ($usd ?? -1) > ($biggestOut['usd'] ?? -1)) {
            $biggestOut = $candidate;
        }
    }
    // whoever sent the first SOL is often the owner's other wallet or their exchange
    $funder = null;
    if ($complete && $firstSig !== null) {
        $raw = $rpc('getTransaction', [$firstSig, ['maxSupportedTransactionVersion' => 1, 'encoding' => 'jsonParsed']], TTL_TX);
        foreach (($raw['error'] ?? null) === null ? tx_flows($raw) : [] as $flow) {
            if ($flow['to'] === $id && $flow['mint'] === SOL_MINT && (float) $flow['amount'] >= SOL_DUST_LAMPORTS / 1e9) {
                $funder = ['address' => $flow['from'], 'name' => api_labels([$flow['from']], $sw)[$flow['from']] ?? '', 'sol' => $flow['amount']];
                break;
            }
        }
    }
    arsort($programs);
    $feeSol = sol_sol($fees);
    $body = [
        'since' => $oldest, 'last' => $latest, 'tx_count' => $scanned, 'complete' => $complete, 'failed' => $failed,
        'failed_pct' => $scanned > 0 ? round(100 * $failed / $scanned, 1) : 0.0,
        'active_days' => count($days), 'busiest' => $busiest,
        'funder' => $funder, 'first_signature' => $firstSig, 'last_signature' => $lastSig,
        'sampled' => count($raws), 'fees_sol' => $feeSol, 'fees_usd' => api_usd((float) $feeSol, $priceMap[SOL_MINT] ?? null),
        'swaps' => $swaps, 'top_program' => $programs === [] ? null : (string) array_key_first($programs), 'tokens_traded' => count($tokens),
        'biggest' => $biggest, 'biggest_out' => $biggestOut,
    ];
    // a scan cut short by a busy node is shown but not kept
    if ($now === null && ($complete || $pages === STORY_PAGES)) {
        file_put_contents($file, json_encode($body));
    }
    return api_ok_body($body);
}

/** @return array<string,float> mint => USD price at that moment */
function api_prices_at(?int $time, array $mints, ?callable $fetcher = null): array
{
    if ($time === null || $mints === []) {
        return [];
    }
    $mints = array_values(array_unique($mints));
    $url = 'https://coins.llama.fi/prices/historical/' . $time . '/' . implode(',', array_map(fn($m) => 'solana:' . $m, $mints));
    $fetcher ??= $GLOBALS['sx_history_fetcher'] ?? fn(string $u) => api_jup_get($u, TTL_TX);
    $data = $fetcher($url);
    $out = [];
    foreach ($mints as $mint) {
        $price = $data['coins']['solana:' . $mint]['price'] ?? null;
        if (is_numeric($price)) {
            $out[$mint] = (float) $price;
        }
    }
    return $out;
}

/** What each signer's wallet gained or lost in this transaction, in SOL and in USD at the time. */
function tx_net_changes(array $raw, array $facts, ?callable $history = null): array
{
    $result = is_array($raw['result'] ?? null) ? $raw['result'] : $raw;
    $meta = $result['meta'] ?? [];
    $message = $result['transaction']['message'] ?? [];
    $keys = array_map(fn($k) => is_array($k) ? (string) ($k['pubkey'] ?? '') : (string) $k, $message['accountKeys'] ?? []);
    $signers = $facts['signers'] ?? [];
    if ($signers === []) {
        return [];
    }
    $tokenDeltas = [];
    $mints = [SOL_MINT];
    foreach (['preTokenBalances' => -1, 'postTokenBalances' => 1] as $field => $sign) {
        foreach (($meta[$field] ?? []) as $b) {
            $owner = (string) ($b['owner'] ?? '');
            if (!in_array($owner, $signers, true)) {
                continue;
            }
            $mint = (string) ($b['mint'] ?? '');
            $decimals = (int) ($b['uiTokenAmount']['decimals'] ?? 0);
            $amount = (float) ($b['uiTokenAmount']['amount'] ?? 0) / (10 ** $decimals);
            $tokenDeltas[$owner][$mint] = ($tokenDeltas[$owner][$mint] ?? 0.0) + $sign * $amount;
        }
    }
    foreach ($tokenDeltas as $byMint) {
        foreach ($byMint as $mint => $delta) {
            if (abs($delta) > 1e-12) {
                $mints[] = (string) $mint;
            }
        }
    }
    $prices = api_prices_at($facts['time'] ?? null, array_values(array_unique($mints)), $history);
    $out = [];
    foreach ($signers as $signer) {
        $index = array_search($signer, $keys, true);
        $lamports = $index === false ? 0 : (int) ($meta['postBalances'][$index] ?? 0) - (int) ($meta['preBalances'][$index] ?? 0);
        $usd = 0.0;
        $priced = true;
        if ($lamports !== 0) {
            $price = $prices[SOL_MINT] ?? null;
            if ($price === null) {
                $priced = false;
            } else {
                $usd += $lamports / 1e9 * $price;
            }
        }
        foreach (($tokenDeltas[$signer] ?? []) as $mint => $delta) {
            if (abs($delta) <= 1e-12) {
                continue;
            }
            $price = $prices[$mint] ?? null;
            if ($price === null) {
                $priced = false;
            } else {
                $usd += $delta * $price;
            }
        }
        $out[] = [
            'address' => $signer,
            'sol_delta' => sol_sol($lamports),
            'usd' => $priced ? round($usd, 2) : null,
        ];
    }
    return $out;
}

/** What the signer moved, priced at the time and today. Takes facts after token views are added. */
function tx_values(array $facts, array $now, ?callable $history = null): array
{
    $moves = array_map(fn($m) => ['symbol' => 'SOL', 'mint' => SOL_MINT] + $m, $facts['sol_moves']);
    $tokens = array_values(array_filter($facts['token_moves'], fn($m) => in_array($m['owner'], $facts['signers'], true)));
    foreach ($tokens !== [] || $moves !== [] ? $tokens : $facts['token_moves'] as $move) {
        $moves[] = ['symbol' => ($move['token']['symbol'] ?? '') ?: 'tokens'] + $move;
    }
    $moves = array_slice($moves, 0, 8);
    $then = api_prices_at($facts['time'], array_column($moves, 'mint'), $history);
    $rows = array_map(fn($m) => [
        'symbol' => $m['symbol'],
        'mint' => $m['mint'],
        'direction' => $m['direction'],
        'amount' => $m['amount'],
        'then_usd' => api_usd((float) $m['amount'], $then[$m['mint']] ?? null),
        'now_usd' => api_usd((float) $m['amount'], $now[$m['mint']] ?? null),
    ], $moves);
    // under a cent is rent or fee noise next to a real movement
    $real = array_values(array_filter($rows, fn($r) => $r['now_usd'] === null || $r['now_usd'] >= 0.01));
    return $real === [] ? $rows : $real;
}

function api_holders(string $mint, string $ip, ?callable $http = null, ?callable $rpc = null): array
{
    if ($limited = api_gate($ip)) {
        return $limited;
    }
    if (sol_detect($mint)['type'] !== 'address' || !sol_base58($mint)) {
        return api_error(400, 'unknown');
    }
    $found = token_holders($mint, $http, $rpc);
    if ($found === null) {
        return api_error(502, 'offline');
    }
    if ($found['holders'] === []) {
        return api_error(404, 'not-found');
    }
    $sum = fn(array $list) => round((float) array_sum(array_column($list, 'pct')), 1);
    $top = array_slice($found['holders'], 0, 10);
    return api_ok_body([
        'holders' => $found['holders'],
        'top10_pct' => $sum($top),
        'top10_wallets_pct' => $sum(array_filter($top, fn($h) => !$h['pool'])),
        'total_holders' => $found['total'],
        'source' => $found['source'],
    ]);
}

/** Up to 20 biggest holders, one row per owner. RugCheck knows the pools by name; the chain is the fallback. */
function token_holders(string $mint, ?callable $http = null, ?callable $rpc = null): ?array
{
    $http ??= fn(string $url) => api_jup_get($url, TTL_POOL);
    $report = $http('https://api.rugcheck.xyz/v1/tokens/' . rawurlencode($mint) . '/report');
    $known = $report['knownAccounts'] ?? [];
    $rows = [];
    $source = 'RugCheck';
    foreach ($report['topHolders'] ?? [] as $holder) {
        $label = $known[$holder['owner'] ?? ''] ?? $known[$holder['address'] ?? ''] ?? null;
        $rows[] = ['owner' => (string) ($holder['owner'] ?? ''), 'pct' => (float) ($holder['pct'] ?? 0), 'label' => (string) ($label['name'] ?? '') ?: known_name((string) ($holder['owner'] ?? '')), 'pool' => ($label['type'] ?? '') === 'AMM'];
    }
    if ($rows === []) {
        $source = 'the chain';
        $rpc = api_rpc($rpc);
        $largest = $rpc('getTokenLargestAccounts', [$mint], TTL_POOL);
        $supply = $rpc('getTokenSupply', [$mint], TTL_POOL);
        $list = $largest['result']['value'] ?? [];
        $total = (float) ($supply['result']['value']['amount'] ?? 0);
        if ($list === [] || $total <= 0) {
            return is_array($report) ? ['holders' => [], 'total' => null, 'source' => $source] : null;
        }
        $accounts = $rpc('getMultipleAccounts', [array_column($list, 'address'), ['encoding' => 'jsonParsed']], TTL_POOL);
        foreach ($list as $i => $entry) {
            $owner = (string) ($accounts['result']['value'][$i]['data']['parsed']['info']['owner'] ?? '');
            if ($owner !== '') {
                $rows[] = ['owner' => $owner, 'pct' => (float) $entry['amount'] / $total * 100, 'label' => known_name($owner), 'pool' => false];
            }
        }
    }
    $holders = [];
    foreach ($rows as $row) {
        $row['pct'] += $holders[$row['owner']]['pct'] ?? 0.0;
        $holders[$row['owner']] = $row;
    }
    usort($holders, fn($a, $b) => $b['pct'] <=> $a['pct']);
    foreach ($holders as &$holder) {
        $holder['pct'] = round($holder['pct'], 2);
    }
    unset($holder);
    return ['holders' => array_slice($holders, 0, 20), 'total' => $report['totalHolders'] ?? null, 'source' => $source];
}

/** Which of the top holders have paid each other, from the newest 100 transactions of each. */
function api_holder_links(string $mint, string $ip, ?callable $http = null, ?callable $rpc = null, ?callable $history = null, ?int $now = null): array
{
    if (sol_detect($mint)['type'] !== 'address' || !sol_base58($mint)) {
        return api_error(400, 'unknown');
    }
    $file = rpc_cache_dir() . '/links-' . sha1($mint) . '.json';
    if ($now === null && ($saved = saved_body($file, 86400)) !== null) {
        return api_ok_body($saved);
    }
    if (!limits_take('links', $ip)['allowed']) {
        return api_error(429, 'rate-limited');
    }
    $found = token_holders($mint, $http, $rpc);
    if ($found === null) {
        return api_error(502, 'offline');
    }
    $history ??= function (string $owner): ?array {
        usleep(400000); // the history API allows about two requests a second
        return helius_history($owner);
    };
    // pools trade with everyone, so a line to one says nothing
    $owners = array_column(array_filter($found['holders'], fn($h) => !$h['pool']), 'owner');
    $isHolder = array_flip($owners);
    $links = [];
    $checked = 0;
    $deadline = microtime(true) + 40;
    foreach ($owners as $owner) {
        $txs = microtime(true) < $deadline ? $history($owner) : null;
        if ($txs === null) {
            continue;
        }
        $checked++;
        foreach ($txs as $tx) {
            foreach ([...($tx['tokenTransfers'] ?? []), ...($tx['nativeTransfers'] ?? [])] as $move) {
                $pair = [(string) ($move['fromUserAccount'] ?? ''), (string) ($move['toUserAccount'] ?? '')];
                // specks of SOL and made-up tokens are how strangers fake a connection
                $real = isset($move['mint']) ? $move['mint'] === $mint || token_meta((string) $move['mint']) !== null : (int) ($move['amount'] ?? 0) >= SOL_DUST_LAMPORTS;
                if ($real && $pair[0] !== $pair[1] && isset($isHolder[$pair[0]], $isHolder[$pair[1]])) {
                    sort($pair);
                    $links[implode(' ', $pair)][(string) $tx['signature']] = true;
                }
            }
        }
    }
    $body = [
        'links' => array_map(fn($key, $sigs) => ['a' => explode(' ', $key)[0], 'b' => explode(' ', $key)[1], 'count' => count($sigs), 'signature' => (string) array_key_first($sigs)], array_keys($links), $links),
        'checked' => $checked,
        'total' => count($owners),
    ];
    if ($checked === 0) {
        return api_error(502, 'offline');
    }
    if ($now === null && $checked === count($owners)) {
        file_put_contents($file, json_encode($body));
    }
    return api_ok_body($body);
}

/** Transfers between two wallets, from the newest transactions of each. */
function api_compare(string $a, string $b, string $ip, ?callable $history = null, ?callable $prices = null): array
{
    foreach ([$a, $b] as $id) {
        if (sol_detect($id)['type'] !== 'address' || !sol_base58($id)) {
            return api_error(400, 'unknown');
        }
    }
    if (!limits_take('pnl', $ip)['allowed']) {
        return api_error(429, 'rate-limited');
    }
    $history ??= fn(string $id) => helius_history($id, 2);
    $moves = [];
    $sampled = [];
    foreach ([$a, $b] as $id) {
        $txs = $history($id);
        $sampled[] = $txs === null ? 0 : count($txs);
        foreach ($txs ?? [] as $tx) {
            foreach ([...($tx['tokenTransfers'] ?? []), ...($tx['nativeTransfers'] ?? [])] as $i => $move) {
                $pair = [(string) ($move['fromUserAccount'] ?? ''), (string) ($move['toUserAccount'] ?? '')];
                if ($pair !== [$a, $b] && $pair !== [$b, $a]) {
                    continue;
                }
                $mint = (string) ($move['mint'] ?? SOL_MINT);
                $amount = isset($move['mint']) ? (float) ($move['tokenAmount'] ?? 0) : (int) ($move['amount'] ?? 0) / 1e9;
                // both histories hold the same transaction, so it is keyed by its place in it
                $moves[$tx['signature'] . $i] = ['signature' => (string) $tx['signature'], 'time' => (int) ($tx['timestamp'] ?? 0), 'from' => $pair[0], 'to' => $pair[1], 'mint' => $mint, 'value' => $amount];
            }
        }
    }
    if ($sampled === [0, 0]) {
        return api_error(502, 'offline');
    }
    usort($moves, fn($x, $y) => $y['time'] <=> $x['time']);
    $priceMap = api_prices(array_values(array_filter(array_column($moves, 'mint'), fn($m) => $m === SOL_MINT || token_meta($m) !== null)), $prices);
    return api_ok_body([
        'count' => count(array_unique(array_column($moves, 'signature'))),
        'moves' => array_map(fn($m) => ['signature' => $m['signature'], 'time' => $m['time'], 'from' => $m['from'], 'to' => $m['to'], 'mint' => $m['mint'], 'token' => token_view($m['mint']), 'amount' => sol_decimal($m['value'], 9), 'usd' => api_usd($m['value'], $priceMap[$m['mint']] ?? null)], array_slice($moves, 0, 20)),
        'sampled' => $sampled,
    ]);
}

/** The newest transactions for a wallet; waits out short rate limits until the deadline. */
function wallet_raws(array $entries, int $limit, int $seconds, callable $rpc): array
{
    $deadline = microtime(true) + $seconds;
    $raws = [];
    foreach (array_slice($entries, 0, $limit) as $entry) {
        do {
            $raw = $rpc('getTransaction', [(string) $entry['signature'], ['maxSupportedTransactionVersion' => 1, 'encoding' => 'jsonParsed']], TTL_TX);
            // the free nodes count requests per 10s, so waiting usually gets the rest
            $wait = ($raw['error'] ?? null) === 'rate-limited' && microtime(true) + 2 < $deadline;
            if ($wait) {
                sleep(2);
            }
        } while ($wait);
        if (($raw['error'] ?? null) !== null || microtime(true) > $deadline) {
            break;
        }
        $raws[(string) $entry['signature']] = $raw;
    }
    return $raws;
}

/** Wallets this one sent to or received from, most active first. Unverified tokens and dust do not count. */
function wallet_connections(array $raws, string $id, ?callable $sw = null): array
{
    $peers = [];
    foreach ($raws as $raw) {
        if (($raw['result']['meta']['err'] ?? null) !== null) {
            continue;
        }
        // unverified tokens and dust are how strangers push themselves into a history
        foreach (tx_flows($raw) as $flow) {
            $way = $flow['from'] === $id ? 'sent' : ($flow['to'] === $id ? 'received' : null);
            $trusted = $flow['mint'] === WSOL ? (float) $flow['amount'] >= SOL_DUST_LAMPORTS / 1e9 : token_meta($flow['mint']) !== null;
            if ($way !== null && $trusted) {
                $peer = $way === 'sent' ? $flow['to'] : $flow['from'];
                $peers[$peer] ??= ['sent' => 0, 'received' => 0];
                $peers[$peer][$way]++;
            }
        }
    }
    uasort($peers, fn($a, $b) => $b['sent'] + $b['received'] <=> $a['sent'] + $a['received']);
    $peers = array_slice($peers, 0, 8, true);
    $names = api_labels(array_keys($peers), $sw);
    $connections = [];
    foreach ($peers as $peer => $count) {
        $connections[] = ['address' => (string) $peer, 'name' => $names[$peer] ?? ''] + $count;
    }
    return $connections;
}

/** The wallet's recent counterparties, for following money from one wallet to the next. Cached for an hour. */
function api_trail(string $id, string $ip, ?callable $rpc = null, ?callable $sw = null, ?int $now = null): array
{
    if (sol_detect($id)['type'] !== 'address' || !sol_base58($id)) {
        return api_error(400, 'unknown');
    }
    $file = rpc_cache_dir() . '/trail-' . sha1($id) . '.json';
    if ($now === null && is_file($file) && time() - (int) filemtime($file) < 3600) {
        $saved = json_decode((string) file_get_contents($file), true);
        if (is_array($saved)) {
            return api_ok_body($saved);
        }
    }
    if (!limits_take('trail', $ip)['allowed']) {
        return api_error(429, 'rate-limited');
    }
    $rpc = api_rpc($rpc);
    $recent = $rpc('getSignaturesForAddress', [$id, ['limit' => 25]], TTL_RECENT);
    if (($recent['error'] ?? null) !== null) {
        return api_rpc_error($recent['error']);
    }
    $entries = $recent['result'] ?? [];
    $raws = wallet_raws($entries, TRAIL_SAMPLE, TRAIL_SECONDS, $rpc);
    $body = ['peers' => wallet_connections($raws, $id, $sw), 'sampled' => count($raws), 'more' => count($entries) > count($raws)];
    // a trail cut short by a busy node is shown but not kept, so the next visit tries again
    if ($now === null && count($raws) === min(count($entries), TRAIL_SAMPLE)) {
        file_put_contents($file, json_encode($body));
    }
    return api_ok_body($body);
}

function api_recap(string $id, string $ip, ?callable $rpc = null, ?callable $prices = null, ?callable $sw = null, ?int $now = null): array
{
    if (sol_detect($id)['type'] !== 'address' || !sol_base58($id)) {
        return api_error(400, 'unknown');
    }
    $file = rpc_cache_dir() . '/recap-' . sha1($id) . '.json';
    if ($now === null && is_file($file) && time() - (int) filemtime($file) < 3600) {
        $saved = json_decode((string) file_get_contents($file), true);
        if (is_array($saved)) {
            return api_ok_body($saved);
        }
    }
    // one recap costs dozens of node calls, so it has its own small budget
    if (!limits_take('recap', $ip)['allowed']) {
        return api_error(429, 'rate-limited');
    }
    $rpc = api_rpc($rpc);
    $recent = $rpc('getSignaturesForAddress', [$id, ['limit' => 1000]], TTL_RECENT);
    if (($recent['error'] ?? null) !== null) {
        return api_rpc_error($recent['error']);
    }
    $since = ($now ?? time()) - 30 * 86400;
    $all = $recent['result'] ?? [];
    $month = array_values(array_filter($all, fn($e) => (int) ($e['blockTime'] ?? 0) >= $since));
    // 30 rolling days, so the count can never read 31
    $days = array_unique(array_map(fn($e) => min(29, intdiv(max(0, ($now ?? time()) - (int) $e['blockTime']), 86400)), $month));

    $raws = wallet_raws(array_slice($month, 0, RECAP_SAMPLE), RECAP_SAMPLE, RECAP_SECONDS, $rpc);

    $fees = 0;
    $swaps = 0;
    $programs = [];
    $moves = [];
    foreach ($raws as $signature => $raw) {
        $message = $raw['result']['transaction']['message'] ?? [];
        $first = $message['accountKeys'][0] ?? null;
        if ((is_array($first) ? ($first['pubkey'] ?? '') : $first) === $id) {
            $fees += (int) ($raw['result']['meta']['fee'] ?? 0);
        }
        foreach (array_unique(array_column($message['instructions'] ?? [], 'programId')) as $program) {
            $name = sol_program_name($program);
            // plumbing and unnamed programs say nothing about what the wallet does
            if (!in_array($program, [SYSTEM_PROGRAM, COMPUTE_PROGRAM, ...MEMO_PROGRAMS], true) && $name !== sol_short($program) && !preg_match('/token/i', $name)) {
                $programs[$name] = ($programs[$name] ?? 0) + 1;
            }
        }
        if (($raw['result']['meta']['err'] ?? null) !== null) {
            continue;
        }
        [$mine] = wallet_deltas($raw, $id);
        if (array_filter($mine, fn($d) => $d > 0) !== [] && array_filter($mine, fn($d) => $d < 0) !== []) {
            $swaps++;
        }
        foreach ($mine as $mint => $delta) {
            if ($mint === WSOL || token_meta((string) $mint) !== null) {
                $moves[] = ['signature' => $signature, 'mint' => (string) $mint, 'amount' => abs($delta)];
            }
        }
    }

    $priceMap = $moves === [] ? [] : api_prices(array_column($moves, 'mint'), $prices);
    $biggest = null;
    foreach ($moves as $move) {
        $usd = api_usd((float) $move['amount'], $priceMap[$move['mint']] ?? null);
        if ($usd !== null && ($biggest === null || $usd > $biggest['usd'])) {
            $biggest = ['signature' => $move['signature'], 'usd' => $usd];
        }
    }
    if ($biggest !== null) {
        $symbol = fn(string $mint) => token_meta($mint)['symbol'] ?? 'tokens';
        $biggest['summary'] = history_summary($raws[$biggest['signature']], $id, api_labels([], $sw), $symbol);
    }
    arsort($programs);

    $body = [
        'tx_count' => count($month),
        'more' => count($all) === 1000 && count($month) === 1000,
        'failed' => count(array_filter($month, fn($e) => ($e['err'] ?? null) !== null)),
        'days_active' => count($days),
        'sampled' => count($raws),
        'swaps' => $swaps,
        'fees_sol' => sol_sol($fees),
        'top_program' => $programs === [] ? null : (string) array_key_first($programs),
        'biggest' => $biggest,
    ];
    // a recap cut short by a busy node should be retried, not kept
    if ($now === null && count($raws) === min(count($month), RECAP_SAMPLE)) {
        file_put_contents($file, json_encode($body));
    }
    return api_ok_body($body);
}
