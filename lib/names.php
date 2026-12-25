<?php
declare(strict_types=1);

/**
 * Solana Name Service. Names registered as .sol became .sns in autumn 2026, and .sol starts again later on a new
 * registry where the same name can have another owner, so an old .sol answer is never passed off as a new one.
 */

const SNS_URL = 'https://sdk-proxy-v2.sns.id/';

/** [status, answer] with status 0 when the service could not be reached. */
function sns_get(string $path): array
{
    $handle = curl_init(SNS_URL . $path);
    curl_setopt_array($handle, [CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 8, CURLOPT_CONNECTTIMEOUT => 4, CURLOPT_USERAGENT => USER_AGENT]);
    $raw = curl_exec($handle);
    return [(int) curl_getinfo($handle, CURLINFO_RESPONSE_CODE), json_decode((string) $raw, true)['result'] ?? null];
}

function sns_address(array $answer): string
{
    return $answer[0] === 200 && is_string($answer[1]) && sol_detect($answer[1])['type'] === 'address' && sol_base58($answer[1]) ? $answer[1] : '';
}

/** The wallet behind a name. 'paused' means a .sol name was asked for and only its .sns twin could be looked up. */
function api_name(string $asked, string $ip, ?callable $http = null): array
{
    $name = mb_strtolower(trim($asked));
    if (!preg_match('/^([^\s\/?#%\\\\]{1,64})\.(sol|sns)$/u', $name, $m)) {
        return api_error(400, 'bad-name');
    }
    if ($limited = api_gate($ip)) {
        return $limited;
    }
    $http ??= sns_get(...);
    if ($m[2] === 'sol' && ($address = sns_address($http('safe-resolve/' . rawurlencode($name)))) !== '') {
        return api_ok_body(['name' => $name, 'address' => $address, 'paused' => false]);
    }
    $answer = $http('resolve/' . rawurlencode($m[1] . '.sns'));
    $address = sns_address($answer);
    if ($address === '') {
        return $answer[0] === 404 || $answer[0] === 400 ? api_error(404, 'name-not-found') : api_error(502, 'offline');
    }
    return api_ok_body(['name' => $m[1] . '.sns', 'address' => $address, 'paused' => $m[2] === 'sol']);
}

/** The name a wallet chose to go by, or ''. One that was since sold or moved is marked stale and ignored. */
function api_wallet_name(string $id, string $ip, ?callable $http = null): array
{
    if (sol_detect($id)['type'] !== 'address' || !sol_base58($id)) {
        return api_error(400, 'unknown');
    }
    $file = rpc_cache_dir() . '/name-' . sha1($id) . '.json';
    if ($http === null && ($saved = saved_body($file, 3600)) !== null) {
        return api_ok_body($saved);
    }
    if ($limited = api_gate($ip)) {
        return $limited;
    }
    [$status, $found] = ($http ?? sns_get(...))('primary-domain/' . $id);
    if ($status !== 200) {
        return api_error(502, 'offline');
    }
    $name = is_array($found) && ($found['stale'] ?? true) === false && is_string($found['reverse'] ?? null) ? $found['reverse'] : '';
    $body = ['name' => $name === '' ? '' : mb_substr($name, 0, 64) . '.sns'];
    if ($http === null) {
        file_put_contents($file, json_encode($body));
    }
    return api_ok_body($body);
}
