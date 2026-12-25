<?php
declare(strict_types=1);

/**
 * Check before you sign: runs an unsigned transaction on a node without sending it and says what it would do.
 * It lists what it sees and what it cannot see. It never says a transaction is safe.
 */

const PRECHECK_MAX_BYTES = 4096;
const STAKE_PROGRAM = 'Stake11111111111111111111111111111111111111';
const LOADER_PROGRAM = 'BPFLoaderUpgradeab1e11111111111111111111111';

/** The raw bytes of a pasted transaction: base64 or base58, with or without its signature slots. */
function precheck_bytes(string $input): ?string
{
    $input = (string) preg_replace('/\s+/', '', trim($input, " \t\n\r\"'`"));
    if (str_contains($input, '%')) {
        $input = rawurldecode($input);
    }
    if ($input === '' || strlen($input) > PRECHECK_MAX_BYTES * 1.4) {
        return null;
    }
    $candidates = [base64_decode(strtr($input, '-_', '+/'), true), sol_base58($input) ? precheck_b58($input) : false];
    foreach ($candidates as $bytes) {
        if (!is_string($bytes) || $bytes === '' || strlen($bytes) > PRECHECK_MAX_BYTES) {
            continue;
        }
        if (precheck_parse($bytes) !== null) {
            return $bytes;
        }
        // some apps hand over only the message: give it empty signature slots so a node will run it
        $signers = ord($bytes[0]) === 0x81 ? null : (ord($bytes[0]) >= 0x80 ? ord($bytes[1] ?? "\0") : ord($bytes[0]));
        $slots = ord($bytes[0]) === 0x81 ? $bytes . str_repeat("\0", 64 * ord($bytes[1] ?? "\0")) : chr((int) $signers) . str_repeat("\0", 64 * (int) $signers) . $bytes;
        if (precheck_parse($slots) !== null) {
            return $slots;
        }
    }
    return null;
}

function precheck_b58(string $text): string
{
    $bytes = [];
    foreach (str_split($text) as $char) {
        $carry = (int) strpos(BASE58, $char);
        foreach ($bytes as $i => $byte) {
            $carry += $byte * 58;
            $bytes[$i] = $carry & 0xff;
            $carry >>= 8;
        }
        while ($carry > 0) {
            $bytes[] = $carry & 0xff;
            $carry >>= 8;
        }
    }
    return str_repeat("\0", strspn($text, '1')) . implode('', array_map('chr', array_reverse($bytes)));
}

/**
 * Accounts and instructions of a legacy, v0 or v1 transaction. Null unless every byte is accounted for.
 * @return array{signers:int,keys:list<string>,instructions:list<array{program:int,accounts:list<int>,data:string}>,lookups:int}|null
 */
function precheck_parse(string $raw): ?array
{
    $at = 0;
    $size = strlen($raw);
    $take = function (int $n) use ($raw, &$at, $size): string {
        if ($n < 0 || $at + $n > $size) {
            throw new UnexpectedValueException('short');
        }
        $at += $n;
        return substr($raw, $at - $n, $n);
    };
    $byte = fn(): int => ord($take(1));
    $length = function () use ($byte): int {
        for ($value = $shift = 0; $shift <= 14; $shift += 7) {
            $b = $byte();
            $value |= ($b & 0x7f) << $shift;
            if ($b < 0x80) {
                return $value;
            }
        }
        throw new UnexpectedValueException('length');
    };
    try {
        $keys = [];
        $instructions = [];
        $lookups = 0;
        if (ord($raw[0] ?? "\0") === 0x81) {
            $byte();
            $signers = $byte();
            $take(2);
            $mask = unpack('V', $take(4))[1];
            $take(32);
            $count = $byte();
            for ($i = 0, $n = $byte(); $i < $n; $i++) {
                $keys[] = perps_b58($take(32));
            }
            $take(4 * substr_count(decbin($mask), '1'));
            $heads = [];
            for ($i = 0; $i < $count; $i++) {
                $heads[] = unpack('Cprogram/Caccounts/vdata', $take(4));
            }
            foreach ($heads as $head) {
                $instructions[] = ['program' => $head['program'], 'accounts' => array_values(unpack('C*', $take($head['accounts'])) ?: []), 'data' => $take($head['data'])];
            }
            $take(64 * $signers);
        } else {
            $signatures = $length();
            $take(64 * $signatures);
            $version = ord($raw[$at] ?? "\0") >= 0x80 ? $byte() & 0x7f : null;
            $signers = $byte();
            $take(2);
            if (($version ?? 0) !== 0 || $signatures !== $signers) {
                return null;
            }
            for ($i = 0, $n = $length(); $i < $n; $i++) {
                $keys[] = perps_b58($take(32));
            }
            $take(32);
            for ($i = 0, $n = $length(); $i < $n; $i++) {
                $program = $byte();
                $instructions[] = ['program' => $program, 'accounts' => array_values(unpack('C*', $take($length())) ?: []), 'data' => $take($length())];
            }
            for ($i = 0, $n = $version === 0 ? $length() : 0; $i < $n; $i++) {
                $take(32);
                foreach ([1, 2] as $_) {
                    $found = $length();
                    $take($found);
                    $lookups += $found;
                }
            }
        }
    } catch (UnexpectedValueException) {
        return null;
    }
    $all = count($keys) + $lookups;
    foreach ($instructions as $ix) {
        if ($ix['program'] >= $all || ($ix['accounts'] !== [] && max($ix['accounts']) >= $all)) {
            return null;
        }
    }
    return $at === $size && $signers > 0 && $signers <= count($keys) ? ['signers' => $signers, 'keys' => $keys, 'instructions' => $instructions, 'lookups' => $lookups] : null;
}

/** What an instruction hands over or changes that balances alone would not show, in one common shape. */
function precheck_action(array $ix): ?array
{
    $program = (string) ($ix['programId'] ?? '');
    $token = in_array($program, TOKEN_PROGRAMS, true);
    // inner instructions arrive already read by the node, the outer ones are raw bytes
    if (is_array($ix['parsed'] ?? null)) {
        $info = $ix['parsed']['info'] ?? [];
        $type = (string) ($ix['parsed']['type'] ?? '');
        return match (true) {
            $token && in_array($type, ['approve', 'approveChecked'], true) => ['kind' => 'approve', 'account' => (string) ($info['source'] ?? ''), 'to' => (string) ($info['delegate'] ?? '')],
            $token && $type === 'revoke' => ['kind' => 'revoke', 'account' => (string) ($info['source'] ?? ''), 'to' => ''],
            $token && $type === 'setAuthority' => ['kind' => in_array($info['authorityType'] ?? '', ['accountOwner', 'closeAccount'], true) ? 'owner' : 'authority', 'account' => (string) ($info['account'] ?? $info['mint'] ?? ''), 'to' => (string) ($info['newAuthority'] ?? '')],
            $token && str_contains(strtolower($type), 'confidential') => ['kind' => 'hidden', 'account' => '', 'to' => ''],
            $program === SYSTEM_PROGRAM && in_array($type, ['assign', 'assignWithSeed'], true) => ['kind' => 'assign', 'account' => (string) ($info['account'] ?? ''), 'to' => (string) ($info['owner'] ?? '')],
            $program === STAKE_PROGRAM && str_starts_with($type, 'authorize') => ['kind' => 'stake', 'account' => (string) ($info['stakeAccount'] ?? ''), 'to' => (string) ($info['newAuthority'] ?? '')],
            $program === LOADER_PROGRAM && str_starts_with($type, 'setAuthority') => ['kind' => 'program', 'account' => (string) ($info['account'] ?? ''), 'to' => (string) ($info['newAuthority'] ?? '')],
            default => null,
        };
    }
    $data = (string) ($ix['bytes'] ?? '');
    $accounts = $ix['accounts'] ?? [];
    $first = (string) ($accounts[0] ?? '');
    if ($token && $data !== '') {
        return match (ord($data[0])) {
            4 => ['kind' => 'approve', 'account' => $first, 'to' => (string) ($accounts[1] ?? '')],
            13 => ['kind' => 'approve', 'account' => $first, 'to' => (string) ($accounts[2] ?? '')],
            5 => ['kind' => 'revoke', 'account' => $first, 'to' => ''],
            6 => ['kind' => in_array(ord($data[1] ?? "\0"), [2, 3], true) ? 'owner' : 'authority', 'account' => $first, 'to' => ord($data[2] ?? "\0") === 1 && strlen($data) >= 35 ? perps_b58(substr($data, 3, 32)) : ''],
            27 => ['kind' => 'hidden', 'account' => '', 'to' => ''],
            default => null,
        };
    }
    $code = strlen($data) >= 4 ? unpack('V', $data)[1] : null;
    return match (true) {
        $program === SYSTEM_PROGRAM && ($code === 1 || $code === 10) => ['kind' => 'assign', 'account' => $first, 'to' => strlen($data) >= 36 ? perps_b58(substr($data, -32)) : ''],
        $program === SYSTEM_PROGRAM && $code === 4 => ['kind' => 'nonce', 'account' => $first, 'to' => ''],
        $program === SYSTEM_PROGRAM && $code === 7 => ['kind' => 'authority', 'account' => $first, 'to' => strlen($data) >= 36 ? perps_b58(substr($data, 4, 32)) : ''],
        $program === STAKE_PROGRAM && in_array($code, [1, 8, 10, 11], true) => ['kind' => 'stake', 'account' => $first, 'to' => strlen($data) >= 36 ? perps_b58(substr($data, 4, 32)) : ''],
        $program === LOADER_PROGRAM && in_array($code, [4, 7], true) => ['kind' => 'program', 'account' => $first, 'to' => (string) ($accounts[2] ?? '')],
        default => null,
    };
}

/** Warnings from the instructions themselves. $mine is every account the signers own, $names labels addresses. */
function precheck_flags(array $actions, array $wallets, array $mine, callable $name): array
{
    $flags = [];
    $revoked = array_column(array_filter($actions, fn($a) => $a['kind'] === 'revoke'), 'account');
    foreach ($actions as $a) {
        $to = $a['to'] === '' ? 'nobody' : $name($a['to']);
        $flag = match ($a['kind']) {
            'approve' => in_array($a['account'], $revoked, true) || in_array($a['to'], $wallets, true) ? null
                : ['bad', 'Lets someone else spend your tokens', $to . ' would be allowed to move tokens out of one of your accounts, now or later, without asking again.', $a['to']],
            'owner' => !in_array($a['account'], $mine, true) || in_array($a['to'], $wallets, true) ? null
                : ['bad', 'Gives away one of your token accounts', 'Control of an account you own would pass to ' . $to . ', along with everything in it.', $a['to']],
            'assign' => !in_array($a['account'], $wallets, true) ? null
                : ['bad', 'Hands over control of your wallet', 'Your wallet itself would be assigned to ' . $to . '. This is a known way to steal a whole wallet.', $a['to']],
            'stake' => in_array($a['to'], $wallets, true) ? null
                : ['bad', 'Hands over staked SOL', 'Control of a stake account would pass to ' . $to . '. Your balance would not change straight away, but the staked SOL would no longer be yours.', $a['to']],
            'program' => ['bad', 'Changes who controls a program', 'The right to change a program’s code would pass to ' . $to . '.', $a['to']],
            'authority' => ['warn', 'Changes an authority', 'Control over a token or account setting would pass to ' . $to . '.', $a['to']],
            'nonce' => ['warn', 'Does not expire', 'It uses a stored number instead of a recent block, so once signed it can be sent hours or days later, when your balances are different.', ''],
            'hidden' => ['warn', 'Hidden amounts', 'It uses private token transfers, so the amounts cannot be previewed.', ''],
            default => null,
        };
        if ($flag !== null) {
            $flags[$flag[1] . $flag[3]] = ['level' => $flag[0], 'title' => $flag[1], 'detail' => $flag[2], 'address' => $flag[3]];
        }
    }
    return array_values($flags);
}

function api_precheck(string $input, string $ip, ?callable $rpc = null, ?callable $prices = null, ?callable $sw = null): array
{
    if (!limits_take('precheck', $ip)['allowed']) {
        return api_error(429, 'rate-limited');
    }
    $bytes = precheck_bytes($input);
    if ($bytes === null) {
        return api_error(400, 'not-a-transaction');
    }
    $tx = precheck_parse($bytes);
    $wallets = array_slice($tx['keys'], 0, $tx['signers']);
    // ttl 0: a pasted transaction is never written to disk
    $run = api_rpc($rpc)('simulateTransaction', [base64_encode($bytes), ['encoding' => 'base64', 'sigVerify' => false, 'replaceRecentBlockhash' => true, 'innerInstructions' => true, 'commitment' => 'confirmed']], 0);
    if (($run['error'] ?? null) !== null) {
        return str_starts_with((string) $run['error'], 'rpc:') ? api_error(422, 'cannot-preview') : api_rpc_error($run['error']);
    }
    $meta = $run['result']['value'] ?? [];
    $keys = [...$tx['keys'], ...($meta['loadedAddresses']['writable'] ?? []), ...($meta['loadedAddresses']['readonly'] ?? [])];
    // a node that leaves out balances cannot tell us what moves, and silence must not look like "nothing"
    $sees = is_array($meta['preBalances'] ?? null) && is_array($meta['postBalances'] ?? null) && is_array($meta['preTokenBalances'] ?? null)
        && is_array($meta['postTokenBalances'] ?? null) && count($meta['preBalances']) === count($keys) && count($meta['postBalances']) === count($keys);
    $failed = ($meta['err'] ?? null) !== null;

    $outer = array_map(fn($ix) => ['programId' => $keys[$ix['program']] ?? '', 'accounts' => array_map(fn($i) => $keys[$i] ?? '', $ix['accounts']), 'bytes' => $ix['data']], $tx['instructions']);
    $inner = array_merge([], ...array_column($meta['innerInstructions'] ?? [], 'instructions'));
    $raw = ['result' => ['blockTime' => null, 'meta' => $meta, 'transaction' => ['message' => ['accountKeys' => $keys, 'instructions' => $outer]]]];
    $flows = $sees && !$failed ? tx_flows($raw) : [];
    $actions = array_values(array_filter(array_map('precheck_action', [...$outer, ...$inner])));
    $names = api_labels([...$wallets, ...array_column($actions, 'to'), ...array_column($flows, 'from'), ...array_column($flows, 'to')], $sw);
    $name = fn(string $address) => $names[$address] ?? sol_short($address);

    $mine = $wallets;
    foreach ($meta['preTokenBalances'] ?? [] as $b) {
        if (in_array($b['owner'] ?? '', $wallets, true)) {
            $mine[] = $keys[$b['accountIndex']] ?? '';
        }
    }
    $flags = precheck_flags($actions, $wallets, $mine, $name);
    foreach ($keys as $address) {
        if (($risk = known_risk($address)) !== null) {
            $flags[] = ['level' => 'bad', 'title' => $risk['title'], 'detail' => $risk['detail'], 'address' => $address];
        }
    }

    $changes = [];
    $mints = [SOL_MINT];
    foreach ($sees && !$failed ? $wallets : [] as $wallet) {
        foreach (wallet_deltas($raw, $wallet)[0] as $mint => $delta) {
            $changes[] = ['wallet' => $wallet, 'mint' => (string) $mint, 'delta' => $delta];
            $mints[] = (string) $mint;
        }
    }
    $priceMap = api_prices(array_values(array_filter(array_unique($mints), fn($m) => $m === SOL_MINT || token_meta($m) !== null)), $prices);
    $label = fn(array $c) => sol_decimal(abs($c['delta']), 6) . ' ' . ($c['mint'] === SOL_MINT ? 'SOL' : (token_meta($c['mint'])['symbol'] ?? 'of an unverified token'));
    $join = fn(array $list) => count($list) < 2 ? implode('', $list) : implode(', ', array_slice($list, 0, -1)) . ' and ' . end($list);
    $out = array_values(array_filter($changes, fn($c) => $c['delta'] < 0));
    $in = array_values(array_filter($changes, fn($c) => $c['delta'] > 0));
    $worth = function (array $list) use ($priceMap): ?float {
        $sum = 0.0;
        foreach ($list as $c) {
            if (!isset($priceMap[$c['mint']])) {
                return null;
            }
            $sum += abs($c['delta']) * $priceMap[$c['mint']];
        }
        return $sum;
    };
    $paid = $worth($out);
    $got = $worth($in);
    if ($out !== [] && $in === []) {
        $flags[] = ['level' => count(array_unique(array_column($out, 'mint'))) > 1 ? 'bad' : 'warn', 'title' => 'You would get nothing back', 'detail' => 'Money leaves and nothing arrives. That is normal when you are paying or sending to someone, and only then.', 'address' => ''];
    } elseif ($paid !== null && $got !== null && $paid > 1 && $got < $paid * 0.9) {
        $flags[] = ['level' => $got < $paid * 0.5 ? 'bad' : 'warn', 'title' => 'You would get back less than you give', 'detail' => 'What leaves is worth about $' . number_format($paid, 2) . ' and what arrives about $' . number_format($got, 2) . ' at today’s prices.', 'address' => ''];
    }
    foreach ($wallets as $i => $wallet) {
        $before = (int) ($meta['preBalances'][$i] ?? 0);
        if ($sees && !$failed && $before > 50000000 && (int) $meta['postBalances'][$i] < $before * 0.05) {
            $flags[] = ['level' => 'bad', 'title' => 'Empties the wallet’s SOL', 'detail' => 'Almost all the SOL in ' . $name($wallet) . ' would be gone.', 'address' => ''];
        }
    }
    if (array_filter($in, fn($c) => $c['mint'] !== SOL_MINT && token_meta($c['mint']) === null) !== []) {
        $flags[] = ['level' => 'warn', 'title' => 'Unverified token', 'detail' => 'What you would receive is not on the verified list. Anyone can make a token with any name, and it may be worth nothing.', 'address' => ''];
    }
    $programs = array_values(array_unique(array_filter(array_column([...$outer, ...$inner], 'programId'))));
    $unnamed = array_values(array_filter($programs, fn($p) => sol_program_name($p) === sol_short($p) && !str_starts_with($p, 'Ed25519SigVerify') && $p !== LOADER_PROGRAM));
    if ($unnamed !== []) {
        $flags[] = ['level' => 'info', 'title' => count($unnamed) === 1 ? 'Runs a program we can’t name' : 'Runs ' . count($unnamed) . ' programs we can’t name', 'detail' => 'Their code could behave differently when it really runs than it does in this preview.', 'address' => $unnamed[0]];
    }
    usort($flags, fn($a, $b) => ['bad' => 0, 'warn' => 1, 'info' => 2][$a['level']] <=> ['bad' => 0, 'warn' => 1, 'info' => 2][$b['level']]);

    $bad = in_array('bad', array_column($flags, 'level'), true);
    $moves = $out === [] && $in === [] ? ($bad ? 'Your balance would look untouched, and that is the trick: what it takes is control. See below.' : 'No tokens or SOL would move, apart from the fee.') : trim(($out === [] ? '' : 'You would send ' . $join(array_map($label, $out)) . ($in === [] ? '.' : ' and')) . ($in === [] ? '' : ($out === [] ? 'You would' : '') . ' receive ' . $join(array_map($label, $in)) . '.'));
    [$verdict, $title] = match (true) {
        $bad => ['danger', $failed ? 'Do not sign this' : 'Stop and read this first'],
        !$sees => ['unknown', 'We could not see what this does'],
        $failed => ['fails', 'It would fail right now'],
        default => ['preview', 'Here is what it would do'],
    };
    $why = $failed ? why_failed($meta['err'], $meta['logs'] ?? []) : null;
    foreach ($flows as &$flow) {
        $flow['token'] = token_view($flow['mint']);
    }
    unset($flow);
    return api_ok_body([
        'verdict' => $verdict,
        'title' => $title,
        'text' => $failed ? $why['detail'] . ' A transaction that fails here can still go through later, so a failure is not a pass.' : ($sees ? $moves : 'The node ran it but did not report balances. Do not treat that as a good sign.'),
        'fee_sol' => isset($meta['fee']) ? sol_sol((int) $meta['fee']) : null,
        'wallets' => $wallets,
        'changes' => array_map(fn($c) => ['wallet' => $c['wallet'], 'mint' => $c['mint'], 'token' => token_view($c['mint']), 'sent' => $c['delta'] < 0, 'amount' => sol_decimal(abs($c['delta']), 9), 'usd' => api_usd(abs($c['delta']), $priceMap[$c['mint']] ?? null)], $changes),
        'flags' => $flags,
        'flows' => $flows,
        'programs' => array_map(fn($p) => ['id' => $p, 'name' => sol_program_name($p)], $programs),
        'names' => (object) $names,
        'prices' => (object) array_filter($priceMap, fn($p) => $p !== null),
    ]);
}
