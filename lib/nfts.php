<?php
declare(strict_types=1);

/** NFTs held by a wallet, through the keyed DAS endpoint. Cached an hour; fungible tokens are left out. */

const NFT_LIMIT = 24;

function api_nfts(string $id, string $ip, ?callable $rpc = null, ?int $now = null): array
{
    if (sol_detect($id)['type'] !== 'address' || !sol_base58($id)) {
        return api_error(400, 'unknown');
    }
    $file = rpc_cache_dir() . '/nfts-' . sha1($id) . '.json';
    if ($now === null && is_file($file) && time() - (int) filemtime($file) < 3600) {
        $saved = json_decode((string) file_get_contents($file), true);
        if (is_array($saved)) {
            return api_ok_body($saved);
        }
    }
    if (!limits_take('nfts', $ip)['allowed']) {
        return api_error(429, 'rate-limited');
    }
    // DAS takes one object as params, not a list
    $out = api_rpc($rpc)('getAssetsByOwner', ['ownerAddress' => $id, 'page' => 1, 'limit' => 50], 3600);
    if (($out['error'] ?? null) !== null) {
        return api_rpc_error($out['error']);
    }
    if (!is_array($out['result']['items'] ?? null)) {
        return api_error(502, 'offline');
    }
    $nfts = [];
    foreach ($out['result']['items'] as $item) {
        if (in_array((string) ($item['interface'] ?? ''), ['FungibleToken', 'FungibleAsset', 'Fungible'], true)) {
            continue;
        }
        $meta = $item['content']['metadata'] ?? [];
        $image = (string) ($item['content']['links']['image'] ?? '');
        // compressed NFTs can come back with a placeholder "data:" image that cannot be shown
        if (!preg_match('#^https?://#', $image)) {
            $image = '';
        }
        $collection = '';
        foreach (($item['grouping'] ?? []) as $group) {
            if (($group['group_key'] ?? '') === 'collection') {
                $collection = (string) ($group['group_value'] ?? '');
            }
        }
        $nfts[] = ['id' => (string) ($item['id'] ?? ''), 'name' => trim((string) ($meta['name'] ?? '')) ?: 'Untitled', 'image' => $image, 'collection' => $collection, 'compressed' => ($item['compression']['compressed'] ?? false) === true];
        if (count($nfts) >= NFT_LIMIT) {
            break;
        }
    }
    $body = ['nfts' => $nfts, 'total' => (int) ($out['result']['total'] ?? count($nfts))];
    if ($now === null) {
        file_put_contents($file, json_encode($body));
    }
    return api_ok_body($body);
}
