<?php
declare(strict_types=1);

/** Local marks: monogram tiles and the program logo map. */

const LOGO_PALETTE = ['#d8ff3e', '#7ad7ff', '#ff9f6b', '#c9a7ff', '#8be28b', '#ffd166'];

const PROGRAM_LOGOS = [
    '11111111111111111111111111111111' => 'system',
    'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA' => 'spl-token',
    'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb' => 'token-2022',
    'ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL' => 'associated-token',
    'MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr' => 'memo',
    'Memo1UhkJRfHyvLMcVucJwxXeuD728EqVDDwQDxFMNo' => 'memo',
    'JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4' => 'jupiter',
    'JUP4Fb2cqiRUcaTHdrPC8h2gNsA2ETXiPDD33WcGuJB' => 'jupiter',
    'ComputeBudget111111111111111111111111111111' => 'compute-budget',
    'AddressLookupTab1e1111111111111111111111111' => 'lookup-table',
    'Vote111111111111111111111111111111111111111' => 'vote',
    'Stake11111111111111111111111111111111111111' => 'stake',
    '675kPX9MHTjS2zt1qfr1NYHuzeLXfQM9H24wFSUt1Mp8' => 'raydium',
    'whirLbMiicVdio4qvUfM5KAg6Ct8VwpYzGff3uctyCc' => 'orca',
    'metaqbxxUerdq28cj1RbAWkYQm3ybzjb6a8bt518x1s' => 'metaplex',
    'SQDS4ep65T869zMMBKyuUq6aD6EgTu8psMjkvj52pCf' => 'squads',
    'SMPLecH534NA9acpos4G6x7uf3LWbCAwZQE9e8ZekMu' => 'squads',
    '6EF8rrecthR5Dkzon8Nwu78hRvfCKubJ14M5uBEwF6P' => 'pumpfun',
    'pAMMBay6oceH9fJKBRHGP5D4bD4sWpmSwMn52FMfXEA' => 'pumpswap',
    'LBUZKhRxPF3XUpBCjp4YzTKgLccjZhTSDM9YuVaPwxo' => 'meteora',
    'KLend2g3cP87fffoy8q1mQqGKjrxjC8boSyAYavgmjD' => 'kamino',
    'dRiftyHA39MWEi3m9aunc5MzRF1JYuBsbn6VPcn33UH' => 'drift',
    'TSWAPaqyCSx2KABk68Shruf4rp7CxcNi8hAsbdwmHbN' => 'tensor',
    'M2mx93ekt1fmXSVkTrUL9xVFHkmME8HTUi5Cyc5aF7K' => 'magiceden',
    'worm2ZoG2kUd4vFXhvjh93UUH596ayRfgQ2MgjNMTth' => 'wormhole',
    'CAMMCzo5YL8w4VFF8KVHrK22GGUsp5VTaW7grrKgrWqK' => 'raydium-clmm',
    'CPMMoo8L3F4NbTegBCKVNunggL7H1ZpdTHKxQB5qKP1C' => 'raydium-cpmm',
    'SPoo1Ku8WFXoNDMHPsrGSTSG1Y47rzgn41SLUNakuHy' => 'stake-pool',
];

function logo_monogram(string $text, string $seed = ''): string
{
    $letter = $text === '' ? '?' : strtoupper(substr($text, 0, 1));
    $colour = LOGO_PALETTE[crc32($seed !== '' ? $seed : $text) % count(LOGO_PALETTE)];
    return '<span class="logo logo-mono" style="background: ' . $colour . '" aria-hidden="true">' . htmlspecialchars((string) $letter, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8') . '</span>';
}

function program_logo(string $programId): ?string
{
    $slug = PROGRAM_LOGOS[$programId] ?? null;
    if ($slug === null) {
        return null;
    }
    $path = 'assets/logos/programs/' . $slug . '.svg';
    return is_file(__DIR__ . '/../' . $path) ? $path : null;
}

function program_logo_html(string $programId): string
{
    $path = program_logo($programId);
    if ($path === null) {
        return '';
    }
    return '<img class="logo" src="' . htmlspecialchars((string) $path, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8') . '" alt="" width="20" height="20" loading="lazy">';
}
