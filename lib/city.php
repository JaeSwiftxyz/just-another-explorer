<?php
declare(strict_types=1);

/** Solana City: one real block at a time, with every transaction sorted by the kind of place it was going. */

const CITY_TTL = 5;
const CITY_RIDERS = 60;
const CITY_BASICS = ['11111111111111111111111111111111', 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA', 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb', 'ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL', 'ComputeBudget111111111111111111111111111111', 'MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr', 'Memo1UhkJRfHyvLMcVucJwxXeuD728EqVDDwQDxFMNo'];
/** The first place with a match wins, so a loan that swaps on the way counts as a loan. */
const CITY_APPS = [
    'casino' => [
        'EtrnLzgbS7nMMy5fbD42kXiUzGg8XQzJ972Xtk1cjWih' => 'Phoenix Perpetuals', 'PERPHjGBqRHArX4DySjwM6UJHiR3sWAatqfdBS2qQJu' => 'Jupiter Perps', 'dRiftyHA39MWEi3m9aunc5MzRF1JYuBsbn6VPcn33UH' => 'Drift',
    ],
    'bank' => [
        'KLend2g3cP87fffoy8q1mQqGKjrxjC8boSyAYavgmjD' => 'Kamino', 'MFv2hWf31Z9kbCa1snEPYctwafyhdvnV7FZnsebVacA' => 'marginfi', 'So1endDq2YkqhipRh3WViPa8hdiSpxWy6z3Z6tMCpAo' => 'Save', 'jup3YeL8QhtSx1e253b2FDvsMNC87fDrgQZivbrndc9' => 'Jupiter Lend',
        'MarBmsSgKXdrN1egZf5sqe1TMai9K1rChYNDJgjq7aD' => 'Marinade', '5ocnV1qiCgaQR8Jb8xWnVbApfaygJ8tNoZfgPwsgx9kx' => 'Sanctum', 'SPoo1Ku8WFXoNDMHPsrGSTSG1Y47rzgn41SLUNakuHy' => 'a stake pool', 'Stake11111111111111111111111111111111111111' => 'Solana staking',
    ],
    'swap' => [
        'JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4' => 'Jupiter', 'JUP4Fb2cqiRUcaTHdrPC8h2gNsA2ETXiPDD33WcGuJB' => 'Jupiter', '675kPX9MHTjS2zt1qfr1NYHuzeLXfQM9H24wFSUt1Mp8' => 'Raydium', 'CAMMCzo5YL8w4VFF8KVHrK22GGUsp5VTaW7grrKgrWqK' => 'Raydium',
        'CPMMoo8L3F4NbTegBCKVNunggL7H1ZpdTHKxQB5qKP1C' => 'Raydium', 'whirLbMiicVdio4qvUfM5KAg6Ct8VwpYzGff3uctyCc' => 'Orca', 'LBUZKhRxPF3XUpBCjp4YzTKgLccjZhTSDM9YuVaPwxo' => 'Meteora', 'cpamdpZCGKUy5JxQXB4dcpGPiikHawvSWAd6mEn1sGG' => 'Meteora',
        'Eo7WjKq67rjJQSZxS6z3YkapzY3eMj6Xy8X5EQVn5UaB' => 'Meteora', '9H6tua7jkLhdm3w8BvgpTn5LZNU7g4ZynDmCiNN3q6Rp' => 'HumidiFi', 'SoLFiHG9TfgtdUXUjWAxi3LtvYuFyDLVhBWxdMZxyCe' => 'SolFi', 'BiSoNHVpsVZW2F7rx2eQ59yQwKxzU5NvBcmKshCSUypi' => 'BisonFi',
        'MNFSTqtC93rEfYHB6hF82sKdZpUDFWkViLByLd1k1Ms' => 'Manifest', 'ZERor4xhbUycZ6gb9ntrhqscUcZmAbQDjEAtCf4hbZY' => 'ZeroFi', 'goonERTdGsjnkZqWuVjs73BZ3Pb9qoCUdBUL17BnS5j' => 'GoonFi', 'PhoeNiXZ8ByJGLkxNfZRnkUfjvmuYqLR89jjFHGqdXY' => 'Phoenix',
    ],
    'meme' => [
        '6EF8rrecthR5Dkzon8Nwu78hRvfCKubJ14M5uBEwF6P' => 'Pump.fun', 'pAMMBay6oceH9fJKBRHGP5D4bD4sWpmSwMn52FMfXEA' => 'PumpSwap', 'LanMV9sAd7wArD4vJFi2qDdfnVhFxYSUg6eADduJ3uj' => 'Raydium LaunchLab', 'dbcij3LWUppWqq96dh6gJWwBifmcGfLSB5D4DuSMaqN' => 'Meteora launch pools',
    ],
    'arcade' => [
        'SAGE2HAwep459SNq61LHvjxPk4pLPEJLoMETef7f7EE' => 'Star Atlas', 'Cargo2VNTPPTi9c1vq1Jw5d3BWUNr18MjRtSupAghKEk' => 'Star Atlas', 'oreV3EG1i9BEgiAJ8b177Z2S2rMarzak4NMv1kULvWv' => 'ORE', 'M2mx93ekt1fmXSVkTrUL9xVFHkmME8HTUi5Cyc5aF7K' => 'Magic Eden',
        'TSWAPaqyCSx2KABk68Shruf4rp7CxcNi8hAsbdwmHbN' => 'Tensor', 'TCMPhJdwDryooaGtiocG1u3xcYbRpiJzb283XfCZsDp' => 'Tensor', 'CoREENxT6tW1HoK8ypY1SxRMZTcVPm7R94rH4PZNhX7d' => 'Metaplex', 'BGUMAp9Gq7iTEuizy4pqaxsTyUCBK68MDfK752saRPUY' => 'Metaplex',
    ],
];

/** Every program a transaction ran, including the ones run by other programs. */
function city_programs(array $tx): array
{
    $keys = [...$tx['transaction']['message']['accountKeys'], ...($tx['meta']['loadedAddresses']['writable'] ?? []), ...($tx['meta']['loadedAddresses']['readonly'] ?? [])];
    $steps = array_merge($tx['transaction']['message']['instructions'], ...array_column($tx['meta']['innerInstructions'] ?? [], 'instructions'));
    return array_values(array_unique(array_filter(array_map(fn($s) => $keys[$s['programIdIndex']] ?? null, $steps))));
}

/** @return array{0:string,1:string} the place, and the app's name when we know it */
function city_place(array $programs): array
{
    foreach (CITY_APPS as $place => $apps) {
        foreach ($programs as $program) {
            if (isset($apps[$program])) {
                return [$place, $apps[$program]];
            }
        }
    }
    return [array_diff($programs, CITY_BASICS) === [] ? 'post' : 'works', ''];
}

function city_block(array $block, int $slot): array
{
    $places = array_fill_keys(['meme', 'swap', 'casino', 'post', 'bank', 'arcade', 'works'], 0);
    $riders = [];
    foreach ($block['transactions'] ?? [] as $tx) {
        [$place, $app] = city_place(city_programs($tx));
        $places[$place]++;
        $riders[] = ['sig' => $tx['transaction']['signatures'][0], 'place' => $place, 'ok' => ($tx['meta']['err'] ?? null) === null, 'app' => $app, 'fee' => (int) ($tx['meta']['fee'] ?? 0)];
    }
    $total = count($riders);
    $shown = min(CITY_RIDERS, $total);
    return [
        'slot' => $slot, 'time' => (int) ($block['blockTime'] ?? 0), 'total' => $total, 'failed' => count(array_filter($riders, fn($r) => !$r['ok'])), 'places' => $places,
        // evenly spread through the block, so the people shown are a fair sample of everybody in it
        'riders' => array_map(fn($i) => $riders[intdiv($i * $total, $shown)], $shown > 0 ? range(0, $shown - 1) : []),
    ];
}

/** Everybody watching shares one block every few seconds, so a crowd costs no more than one visitor. */
function api_city(?callable $rpc = null): array
{
    $file = rpc_cache_dir() . '/city.json';
    if (($saved = saved_body($file, CITY_TTL)) !== null) {
        return api_ok_body($saved);
    }
    @mkdir(dirname($file), 0775, true);
    $lock = fopen($file . '.lock', 'c');
    if ($lock === false || !flock($lock, LOCK_EX | LOCK_NB)) {
        $old = saved_body($file, 60);
        return $old !== null ? api_ok_body($old) : api_error(502, 'offline');
    }
    // whole blocks are big, so this spares the keyed node's allowance
    putenv('SX_PUBLIC_FIRST=1');
    $rpc = api_rpc($rpc);
    $slot = $rpc('getSlot', [['commitment' => 'confirmed']], 0)['result'] ?? null;
    // a slot can be empty, and a node can be a moment behind itself
    foreach (is_int($slot) ? [2, 3, 5] : [] as $back) {
        $block = $rpc('getBlock', [$slot - $back, ['commitment' => 'confirmed', 'encoding' => 'json', 'transactionDetails' => 'full', 'rewards' => false, 'maxSupportedTransactionVersion' => 1]], 0)['result'] ?? null;
        if (is_array($block) && ($block['transactions'] ?? []) !== []) {
            $body = city_block($block, $slot - $back);
            file_put_contents($file, json_encode($body));
            return api_ok_body($body);
        }
    }
    $old = saved_body($file, 60);
    return $old !== null ? api_ok_body($old) : api_error(502, 'offline');
}
