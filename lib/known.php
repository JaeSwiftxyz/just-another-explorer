<?php
declare(strict_types=1);

/**
 * Names for wallets that are public knowledge: exchanges, wallets from published hack reports, and the US sanctions list.
 * shortcut: known-wallets.json is a copy checked by hand on the date inside it, so a newer hack is missing until it is added.
 */

/** @return array{taken:string,exchanges:array<string,string>,hacks:array<string,string>,sanctioned:string[]} */
function known_wallets(): array
{
    static $known = null;
    return $known ??= json_decode((string) file_get_contents(__DIR__ . '/known-wallets.json'), true);
}

function known_name(string $address): string
{
    $known = known_wallets();
    if (in_array($address, $known['sanctioned'], true)) {
        return 'Sanctioned wallet';
    }
    return $known['exchanges'][$address] ?? $known['hacks'][$address] ?? '';
}

/** A warning when an address is on the sanctions list or in a hack report, otherwise null. */
function known_risk(string $address): ?array
{
    $known = known_wallets();
    $when = gmdate('F Y', (int) strtotime($known['taken']));
    if (in_array($address, $known['sanctioned'], true)) {
        return ['title' => 'On the US sanctions list', 'detail' => "The US Treasury’s sanctions list names this address (checked $when). Sending it money or taking money from it can be against the law.", 'addresses' => [$address]];
    }
    if (isset($known['hacks'][$address])) {
        return ['title' => 'Named in a hack report', 'detail' => "Public research by the investigator tayvano lists this wallet as having received stolen funds: {$known['hacks'][$address]}. Do not send it anything.", 'addresses' => [$address]];
    }
    return null;
}
