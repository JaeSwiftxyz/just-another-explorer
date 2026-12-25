<?php
declare(strict_types=1);

function c_account(string $key, string $amount, array $info = [], string $program = TOKEN_PROGRAMS[0]): array
{
    return ['pubkey' => $key, 'account' => ['owner' => $program, 'lamports' => 2039280, 'space' => 165, 'data' => ['parsed' => ['info' => $info + ['mint' => API_USDC, 'state' => 'initialized', 'tokenAmount' => ['amount' => $amount, 'decimals' => 6]]]]]];
}

const C_EMPTY = 'BWRXmCdPZBZiwhgToE2UZMiG2f3FgkVnmdQzySmTyRKf';
const C_SPENDER = '8QBADhmAdbsBetCPubskmy2zdQpKUXtHV5Vpzx984w7g';
const C_FROZEN = '9wwXecxSpFkDiNofsWrXEtSNUACsEHB2F6rcgGUAFQc';

function c_rpc(mixed $error = null): callable
{
    return fn(string $method, array $params) => match ($method) {
        'getTokenAccountsByOwner' => api_ok(['value' => $params[1]['programId'] === TOKEN_PROGRAMS[0] ? [
            c_account(C_EMPTY, '0'),
            c_account(C_SPENDER, '500', ['delegate' => I_OTHER, 'delegatedAmount' => ['amount' => '1', 'decimals' => 6]]),
            c_account(C_FROZEN, '500', ['state' => 'frozen', 'delegate' => I_OTHER, 'delegatedAmount' => ['amount' => '1', 'decimals' => 6]]),
        ] : []]),
        'getMinimumBalanceForRentExemption' => api_ok(329600),
        'getLatestBlockhash' => api_ok(['value' => ['blockhash' => I_OTHER]]),
        'simulateTransaction' => api_ok(['value' => ['err' => $error]]),
    };
}

test('the clean-up list has empty accounts and permissions, never frozen ones', function (): void {
    $body = api_clean_list(I_ME, api_test_ip(), c_rpc())['body'];
    assert_same(['revoke:' . C_SPENDER, 'close:' . C_EMPTY, 'refund:' . C_SPENDER], array_column($body['items'], 'key'));
    assert_same(['0', '0.00203928', '0.001284805'], array_column($body['items'], 'sol'));
});

test('a refund is only offered on what is really spare', function (): void {
    $do = fn(array $info, int $lamports, ?int $space = 165) => array_column(clean_items([array_replace_recursive(c_account(C_SPENDER, '5', $info), ['account' => ['lamports' => $lamports, 'space' => $space]])], I_ME, 2575.0), 'lamports');
    assert_same([1284805], $do([], 2039280));
    assert_same([], $do([], 754475), 'opened at today’s deposit');
    assert_same([], $do([], 754475 + 4999), 'less than the fee');
    assert_same([], $do(['isNative' => true], 9000000000), 'wrapped SOL is a balance, not a deposit');
    assert_same([], $do([], 2039280, null), 'size not known');
    $down = fn(string $m, array $p) => $m === 'getMinimumBalanceForRentExemption' ? api_fail('offline') : c_rpc()($m, $p);
    assert_same(502, api_clean_list(I_ME, api_test_ip(), $down)['status']);
});

test('a clean-up can only touch the owner’s listed accounts and pays only the owner', function (): void {
    $body = api_clean(['owner' => I_ME, 'items' => ['close:' . C_EMPTY, 'revoke:' . C_SPENDER, 'refund:' . C_SPENDER, 'revoke:' . C_FROZEN, 'close:' . C_SPENDER, 'close:' . ADDR]], api_test_ip(), c_rpc())['body'];
    assert_same(['close:' . C_EMPTY, 'refund:' . C_SPENDER, 'revoke:' . C_SPENDER], $body['items']);
    $tx = precheck_parse(base64_decode($body['transaction'], true));
    assert_same([I_ME, C_EMPTY, C_SPENDER, TOKEN_PROGRAMS[0]], $tx['keys']);
    assert_same(1, $tx['signers']);
    // close and refund: SOL to 0, signed by 0. revoke: account 2, signed by 0
    assert_same([[3, [1, 0, 0], chr(9)], [3, [2, 0, 0], chr(38)], [3, [2, 0], chr(5)]], array_map(fn($i) => [$i['program'], $i['accounts'], $i['data']], $tx['instructions']));
    assert_same(422, api_clean(['owner' => I_ME, 'items' => ['close:' . C_EMPTY]], api_test_ip(), c_rpc('AccountNotFound'))['status'], 'a refusal is not handed over to sign');
    assert_same(404, api_clean(['owner' => I_ME, 'items' => ['close:' . ADDR]], api_test_ip(), c_rpc())['status']);
    assert_same(400, api_clean(['owner' => 'x', 'items' => ['close:' . C_EMPTY]], api_test_ip(), c_rpc())['status']);
});

test('a full batch still fits in one Solana transaction', function (): void {
    $items = [];
    for ($i = 0; $i < CLEAN_BATCH; $i++) {
        $items[] = ['account' => perps_b58(str_repeat(chr($i + 1), 32)), 'program' => TOKEN_PROGRAMS[$i % 2], 'do' => 'close'];
    }
    $raw = clean_transaction(I_ME, $items, I_OTHER);
    assert_true(strlen($raw) <= 1100 && count(precheck_parse($raw)['instructions']) === CLEAN_BATCH, strlen($raw) . ' bytes');
});
