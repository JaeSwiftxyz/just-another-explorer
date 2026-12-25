<?php
declare(strict_types=1);

/**
 * One sentence, written from the facts we already decoded. Cached per object,
 * capped per IP, and always optional: facts render with or without it.
 */

const LLM_MODEL = 'claude-haiku-5-5';
const LLM_MAX_TOKENS = 1200;
const LLM_TIMEOUT_S = 45;
// facts wait for the inline sentence, so it gets less time than a retry
const LLM_INLINE_TIMEOUT_S = 10;

function llm_config(?array $override = null): array
{
    $config = ['api_key' => getenv('LLM_API_KEY') ?: '', 'base_url' => getenv('LLM_BASE_URL') ?: 'https://api.venice.ai/api/v1'];
    $file = getenv('SX_LLM_FILE') ?: '/var/lib/just-another-explorer/llm.json';
    if (!is_file($file)) {
        $file = __DIR__ . '/../data/llm.json';
    }
    if ($config['api_key'] === '' && is_file($file)) {
        $saved = json_decode((string) file_get_contents($file), true);
        if (is_array($saved)) {
            $config['api_key'] = $saved['api_key'] ?? $saved['LLM_API_KEY'] ?? '';
            $config['base_url'] = $saved['base_url'] ?? $config['base_url'];
        }
    }
    return $override === null ? $config : array_merge($config, $override);
}

function llm_send(string $prompt, array $config): array
{
    $handle = curl_init($config['base_url'] . '/chat/completions');
    curl_setopt_array($handle, [
        CURLOPT_POST => true,
        CURLOPT_HTTPHEADER => ['content-type: application/json', 'Authorization: Bearer ' . $config['api_key']],
        CURLOPT_POSTFIELDS => json_encode([
            'model' => LLM_MODEL,
            'max_tokens' => LLM_MAX_TOKENS,
            'messages' => [
                ['role' => 'system', 'content' => 'You write short, plain, accurate sentences about Solana activity.'],
                ['role' => 'user', 'content' => $prompt],
            ],
        ]),
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_TIMEOUT => $config['timeout'] ?? LLM_TIMEOUT_S,
        CURLOPT_USERAGENT => USER_AGENT,
    ]);
    $raw = curl_exec($handle);
    $errno = curl_errno($handle);
    $status = (int) curl_getinfo($handle, CURLINFO_RESPONSE_CODE);
    if ($errno !== 0 || $status !== 200) {
        return ['error' => 'llm-error'];
    }
    $payload = json_decode((string) $raw, true);
    $text = trim((string) ($payload['choices'][0]['message']['content'] ?? ''));
    return $text === '' ? ['error' => 'llm-error'] : ['text' => $text];
}

function explain_prompt(string $kind, array $facts, bool $simple = false): string
{
    $slim = $facts;
    if (isset($slim['instructions'])) {
        $slim['instructions'] = array_slice($slim['instructions'], 0, 30);
    }
    if (isset($slim['log_tail'])) {
        $slim['log_tail'] = array_slice($slim['log_tail'], -4);
    }
    $json = json_encode($slim, JSON_UNESCAPED_SLASHES);
    if (strlen($json) > 6000) {
        $json = substr($json, 0, 5999);
    }
    $what = $kind === 'tx' ? 'one Solana transaction' : 'one Solana block';
    return "Here is {$what}'s decoded data: instructions, balance movements, signers, fee and outcome.\n"
        . "In 2-4 plain sentences, for someone who does not read JSON, say what happened and who it helped or cost. "
        . "If it failed, say why. Use only these facts; do not invent tokens, prices or names. Amounts in the data are already whole tokens or SOL as people write them (an amount of 9931920 for USDC means 9,931,920 USDC): never divide or rescale them by decimals. "
        . ($simple ? "The reader is new to crypto: use everyday words, up to 6 short sentences, and explain any term such as wallet, fee, swap or token the first time you use it. " : '')
        . "If the data is too thin to say anything, say that plainly instead.\n\nDATA:\n" . $json;
}

/** One short sentence for the top of the card, cached on its own so a miss never costs the long one. */
function llm_gist(string $kind, string $id, array $facts, ?callable $sender = null, ?array $override = null): string
{
    $file = rpc_cache_dir() . '/explain-' . $kind . '-short-' . sha1($id) . '.json';
    if (is_file($file)) {
        $saved = json_decode((string) file_get_contents($file), true);
        if (is_array($saved) && ($saved['text'] ?? '') !== '') {
            return (string) $saved['text'];
        }
    }
    $config = llm_config($override);
    if ($config['api_key'] === '') {
        return '';
    }
    $slim = $facts;
    unset($slim['instructions'], $slim['accounts'], $slim['log_tail']);
    $prompt = "Here is one Solana {$kind}'s decoded data.\n"
        . "Write ONE sentence, under 14 words, saying what it is or did, for someone who does not read JSON. "
        . "For a swap say what was traded (for example 'A wallet swapped 2 SOL for 340 USDC.'). "
        . "Amounts are already whole tokens, never divide them. "
        . "No addresses, no fee amounts, no prices, no advice. If it failed, say it failed. Use only these facts.\n\nDATA:\n"
        . substr((string) json_encode($slim, JSON_UNESCAPED_SLASHES), 0, 4000);
    $out = ($sender ?? fn(string $p, array $c) => llm_send($p, $c))($prompt, $config);
    $text = trim((string) ($out['text'] ?? ''));
    // one line only, and not something the card would have to truncate
    $text = (string) preg_replace('/\s+/', ' ', $text);
    if ($text === '' || strlen($text) > 140) {
        return '';
    }
    if (!is_dir(rpc_cache_dir())) {
        mkdir(rpc_cache_dir(), 0775, true);
    }
    file_put_contents($file, json_encode(['text' => $text]));
    return $text;
}

function explain(string $kind, string $id, array $facts, ?callable $sender = null, ?array $override = null, bool $simple = false): array
{
    $file = rpc_cache_dir() . '/explain-' . $kind . ($simple ? '-new' : '') . '-' . sha1($id) . '.json';
    $ttl = $kind === 'block' ? 3600 : 0;
    if (is_file($file) && ($ttl === 0 || time() - (int) filemtime($file) < $ttl)) {
        $saved = json_decode((string) file_get_contents($file), true);
        if (is_array($saved) && ($saved['text'] ?? '') !== '') {
            return ['text' => $saved['text'], 'cached' => true, 'error' => null];
        }
    }

    $config = llm_config($override);
    if ($config['api_key'] === '') {
        return ['text' => '', 'cached' => false, 'error' => 'no-key'];
    }

    $sender = $sender ?? fn(string $prompt, array $cfg) => llm_send($prompt, $cfg);
    $out = $sender(explain_prompt($kind, $facts, $simple), $config);
    if (isset($out['error'])) {
        return ['text' => '', 'cached' => false, 'error' => 'llm-error'];
    }

    $text = trim((string) ($out['text'] ?? ''));
    if ($text === '') {
        return ['text' => '', 'cached' => false, 'error' => 'llm-error'];
    }
    if (!is_dir(rpc_cache_dir())) {
        mkdir(rpc_cache_dir(), 0775, true);
    }
    file_put_contents($file, json_encode(['text' => $text]));
    return ['text' => $text, 'cached' => false, 'error' => null];
}
