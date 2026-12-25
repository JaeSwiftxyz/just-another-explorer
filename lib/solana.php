<?php
declare(strict_types=1);

/**
 * Solana-only input handling: what the pasted thing is, and how to print it.
 *
 * base58, 86-90 chars -> transaction signature
 * base58, 32-44 chars -> address (account, mint, program, wallet)
 * digits              -> slot
 * anything else       -> unknown, and the page says what it accepts
 */

const TOKEN_PROGRAMS = ['TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA', 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb'];
const BASE58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';

function sol_base58(string $value): bool
{
    return $value !== '' && strspn($value, BASE58) === strlen($value);
}

function sol_detect(string $input): array
{
    $value = trim($input);
    $length = strlen($value);
    if ($length >= 1 && $length <= 12 && ctype_digit($value)) {
        return ['type' => 'block', 'id' => $value];
    }
    if (sol_base58($value)) {
        if ($length >= 86 && $length <= 90) {
            return ['type' => 'tx', 'id' => $value];
        }
        if ($length >= 32 && $length <= 44) {
            return ['type' => 'address', 'id' => $value];
        }
    }
    return ['type' => 'unknown', 'id' => $value];
}

function sol_sol(int $lamports): string
{
    $sign = $lamports < 0 ? '-' : '';
    $lamports = abs($lamports);
    $whole = intdiv($lamports, 1000000000);
    $fraction = str_pad((string) ($lamports % 1000000000), 9, '0', STR_PAD_LEFT);
    $fraction = rtrim($fraction, '0');
    return $sign . $whole . ($fraction === '' ? '' : '.' . $fraction);
}

function sol_short(string $id, int $head = 7): string
{
    if (strlen($id) <= $head + 6) {
        return $id;
    }
    return substr($id, 0, $head) . '…' . substr($id, -5);
}

function sol_program_name(string $id): string
{
    static $known = [
        '11111111111111111111111111111111' => 'System Program',
        'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA' => 'SPL Token',
        'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb' => 'Token-2022',
        'ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL' => 'Associated Token',
        'MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr' => 'Memo',
        'Memo1UhkJRfHyvLMcVucJwxXeuD728EqVDDwQDxFMNo' => 'Memo',
        'JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4' => 'Jupiter v6',
        'JUP4Fb2cqiRUcaTHdrPC8h2gNsA2ETXiPDD33WcGuJB' => 'Jupiter v4',
        'ComputeBudget111111111111111111111111111111' => 'Compute Budget',
        'AddressLookupTab1e1111111111111111111111111' => 'Address Lookup Table',
        'Vote111111111111111111111111111111111111111' => 'Vote',
        'Stake11111111111111111111111111111111111111' => 'Stake',
        '675kPX9MHTjS2zt1qfr1NYHuzeLXfQM9H24wFSUt1Mp8' => 'Raydium AMM',
        'whirLbMiicVdio4qvUfM5KAg6Ct8VwpYzGff3uctyCc' => 'Orca Whirlpool',
        'metaqbxxUerdq28cj1RbAWkYQm3ybzjb6a8bt518x1s' => 'Metaplex',
        'SQDS4ep65T869zMMBKyuUq6aD6EgTu8psMjkvj52pCf' => 'Squads v4',
        'SMPLecH534NA9acpos4G6x7uf3LWbCAwZQE9e8ZekMu' => 'Squads v3',
        '6EF8rrecthR5Dkzon8Nwu78hRvfCKubJ14M5uBEwF6P' => 'Pump.fun',
        'pAMMBay6oceH9fJKBRHGP5D4bD4sWpmSwMn52FMfXEA' => 'PumpSwap',
        'LBUZKhRxPF3XUpBCjp4YzTKgLccjZhTSDM9YuVaPwxo' => 'Meteora DLMM',
        'KLend2g3cP87fffoy8q1mQqGKjrxjC8boSyAYavgmjD' => 'Kamino Lend',
        'dRiftyHA39MWEi3m9aunc5MzRF1JYuBsbn6VPcn33UH' => 'Drift v2',
        'TSWAPaqyCSx2KABk68Shruf4rp7CxcNi8hAsbdwmHbN' => 'Tensor Swap',
        'M2mx93ekt1fmXSVkTrUL9xVFHkmME8HTUi5Cyc5aF7K' => 'Magic Eden v2',
        'worm2ZoG2kUd4vFXhvjh93UUH596ayRfgQ2MgjNMTth' => 'Wormhole Bridge',
        'CAMMCzo5YL8w4VFF8KVHrK22GGUsp5VTaW7grrKgrWqK' => 'Raydium CLMM',
        'CPMMoo8L3F4NbTegBCKVNunggL7H1ZpdTHKxQB5qKP1C' => 'Raydium CPMM',
        'SPoo1Ku8WFXoNDMHPsrGSTSG1Y47rzgn41SLUNakuHy' => 'SPL Stake Pool',
    ];
    return $known[$id] ?? sol_short($id);
}
