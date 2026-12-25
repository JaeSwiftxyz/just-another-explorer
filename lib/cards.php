<?php
declare(strict_types=1);

/** Draws the 1200x630 share cards. Everything is drawn three times too big and shrunk, because GD cannot smooth edges itself. */

const CARD_SCALE = 3;
const CARD_COLOURS = ['#34d399', '#8b5cf6', '#f59e0b', '#38bdf8', '#ec4899', '#64748b'];

final class Card
{
    public GdImage $img;

    public function __construct()
    {
        $this->img = imagecreatetruecolor(OG_WIDTH * CARD_SCALE, OG_HEIGHT * CARD_SCALE);
    }

    public function colour(string $hex, float $opacity = 1.0): int
    {
        [$r, $g, $b] = sscanf($hex, '#%02x%02x%02x');
        return imagecolorallocatealpha($this->img, $r, $g, $b, (int) round(127 * (1 - $opacity)));
    }

    /** $size and positions are in card pixels; $y is the baseline. Returns the width. */
    public function text(string $text, float $x, float $y, float $size, string $hex, string $font = 'bold', string $align = 'left'): float
    {
        $width = card_width($text, $size, $font);
        $x -= $align === 'right' ? $width : ($align === 'center' ? $width / 2 : 0);
        imagettftext($this->img, $size * 0.75 * CARD_SCALE, 0, (int) ($x * CARD_SCALE), (int) ($y * CARD_SCALE), $this->colour($hex), card_font($font), $text);
        return $width;
    }

    public function shape(array $points, int $colour): void
    {
        imagefilledpolygon($this->img, array_map(fn($p) => (int) round($p * CARD_SCALE), $points), $colour);
    }

    public function box(float $x, float $y, float $w, float $h, float $radius, int $colour): void
    {
        $points = [];
        foreach ([[$x + $w - $radius, $y + $radius, -90], [$x + $w - $radius, $y + $h - $radius, 0], [$x + $radius, $y + $h - $radius, 90], [$x + $radius, $y + $radius, 180]] as [$cx, $cy, $from]) {
            for ($a = $from; $a <= $from + 90; $a += 6) {
                array_push($points, $cx + cos(deg2rad($a)) * $radius, $cy + sin(deg2rad($a)) * $radius);
            }
        }
        $this->shape($points, $colour);
    }

    /** The site's raised panel: light from the top left, shadow to the bottom right. */
    public function panel(float $x, float $y, float $w, float $h, float $radius = 24): void
    {
        for ($i = 14; $i > 0; $i -= 2) {
            $this->box($x + 8 - $i, $y + 8 - $i, $w + 2 * $i, $h + 2 * $i, $radius + $i, $this->colour('#0d0f13', 0.075));
            $this->box($x - 6 - $i, $y - 6 - $i, $w + 2 * $i, $h + 2 * $i, $radius + $i, $this->colour('#343b48', 0.05));
        }
        $this->box($x, $y, $w, $h, $radius, $this->colour('#232831'));
    }

    public function disc(float $x, float $y, float $radius, int $colour): void
    {
        imagefilledellipse($this->img, (int) ($x * CARD_SCALE), (int) ($y * CARD_SCALE), (int) ($radius * 2 * CARD_SCALE), (int) ($radius * 2 * CARD_SCALE), $colour);
    }

    public function line(array $points, float $width, int $colour): void
    {
        foreach (array_slice($points, 0, -1) as $i => [$x1, $y1]) {
            [$x2, $y2] = $points[$i + 1];
            $length = hypot($x2 - $x1, $y2 - $y1) ?: 1;
            [$dx, $dy] = [($y2 - $y1) / $length * $width / 2, ($x1 - $x2) / $length * $width / 2];
            $this->shape([$x1 + $dx, $y1 + $dy, $x2 + $dx, $y2 + $dy, $x2 - $dx, $y2 - $dy, $x1 - $dx, $y1 - $dy], $colour);
            $this->disc($x2, $y2, $width / 2, $colour);
        }
    }

    /** A picture cropped to a circle. Without a usable picture it is a coin with the first letter on it. */
    public function round(?string $bytes, string $letter, float $x, float $y, float $radius): void
    {
        $size = (int) ($radius * 2 * CARD_SCALE);
        $picture = $bytes === null ? false : @imagecreatefromstring($bytes);
        if ($picture === false) {
            $this->disc($x, $y, $radius, $this->colour('#3a4252'));
            $this->text(mb_strtoupper(mb_substr($letter, 0, 1)), $x, $y + $radius * 0.36, $radius, '#e8edf5', 'bold', 'center');
            return;
        }
        $side = min(imagesx($picture), imagesy($picture));
        $coin = imagecreatetruecolor($size, $size);
        imagefill($coin, 0, 0, imagecolorallocate($coin, 35, 40, 49));
        imagecopyresampled($coin, $picture, 0, 0, intdiv(imagesx($picture) - $side, 2), intdiv(imagesy($picture) - $side, 2), $size, $size, $side, $side);
        // copied row by row, each as wide as the circle is there
        for ($row = 0; $row < $size; $row++) {
            $half = (int) sqrt(max(0, ($size / 2) ** 2 - ($row - $size / 2 + 0.5) ** 2));
            imagecopy($this->img, $coin, (int) ($x * CARD_SCALE) - $half, (int) (($y - $radius) * CARD_SCALE) + $row, intdiv($size, 2) - $half, $row, $half * 2, 1);
        }
    }

    public function coin(string $mint, string $symbol, float $x, float $y, float $radius): void
    {
        if ($mint !== SOL_MINT) {
            $logo = logo_resolve($mint);
            $this->round($logo['type'] === 'image/svg+xml' ? null : $logo['body'], $symbol, $x, $y, $radius);
            return;
        }
        $this->disc($x, $y, $radius, $this->colour('#0b0d11'));
        foreach ([['#19fb9b', -1, 1], ['#6f8cf0', 0, -1], ['#c44df0', 1, 1]] as [$hex, $row, $lean]) {
            [$w, $h, $s] = [$radius * 0.5, $radius * 0.13, $radius * 0.13 * $lean];
            $cy = $y + $row * $radius * 0.36;
            $this->shape([$x - $w + $s, $cy - $h, $x + $w + $s, $cy - $h, $x + $w - $s, $cy + $h, $x - $w - $s, $cy + $h], $this->colour($hex));
        }
    }

    public function wallet(float $x, float $y, float $radius): void
    {
        $this->disc($x, $y, $radius, $this->colour('#0f1216'));
        $u = $radius / 12;
        $this->box($x - 7 * $u, $y - 5 * $u, 14 * $u, 10 * $u, 2.4 * $u, $this->colour('#e8edf5'));
        $this->box($x - 5.4 * $u, $y - 3.4 * $u, 10.8 * $u, 6.8 * $u, 1.2 * $u, $this->colour('#0f1216'));
        $this->disc($x + 3.2 * $u, $y, 1.4 * $u, $this->colour('#34d399'));
    }

    /** Two arrows passing each other, for a program rather than a wallet. */
    public function app(float $x, float $y, float $radius): void
    {
        $this->disc($x, $y, $radius, $this->colour('#0f1216'));
        $u = $radius / 12;
        foreach ([[-1, 1, '#e8edf5'], [1, -1, '#34d399']] as [$side, $way, $hex]) {
            $cy = $y + $side * 2.7 * $u;
            $tip = $x + $way * 6 * $u;
            $this->line([[$x - $way * 6 * $u, $cy], [$tip, $cy]], 1.7 * $u, $this->colour($hex));
            $this->line([[$tip - $way * 2.6 * $u, $cy - 2.4 * $u], [$tip, $cy], [$tip - $way * 2.6 * $u, $cy + 2.4 * $u]], 1.7 * $u, $this->colour($hex));
        }
    }

    public function png(): string
    {
        $out = imagecreatetruecolor(OG_WIDTH, OG_HEIGHT);
        imagecopyresampled($out, $this->img, 0, 0, 0, 0, OG_WIDTH, OG_HEIGHT, OG_WIDTH * CARD_SCALE, OG_HEIGHT * CARD_SCALE);
        ob_start();
        imagepng($out, null, 6);
        return (string) ob_get_clean();
    }
}

function card_font(string $name): string
{
    return __DIR__ . '/../assets/og/' . ['bold' => 'PlusJakartaSans-700.ttf', 'text' => 'PlusJakartaSans-500.ttf', 'mono' => 'IBMPlexMono-Medium.ttf'][$name];
}

function card_width(string $text, float $size, string $font = 'bold'): float
{
    // measured large, since GD rounds small sizes to whole pixels
    $box = imagettfbbox(75, 0, card_font($font), $text);
    return ($box[2] - $box[0]) * $size / 100;
}

/** Cuts text to a width, ending in an ellipsis. */
function card_fit(string $text, float $size, float $max, string $font = 'bold'): string
{
    if (card_width($text, $size, $font) <= $max) {
        return $text;
    }
    while ($text !== '' && card_width($text . '…', $size, $font) > $max) {
        $text = mb_substr($text, 0, -1);
    }
    return rtrim($text, ' ,.·') . '…';
}

/** @return string[] */
function card_lines(string $text, float $size, float $max, int $count, string $font = 'bold'): array
{
    $lines = [''];
    foreach (explode(' ', $text) as $word) {
        $try = ltrim(end($lines) . ' ' . $word);
        if (card_width($try, $size, $font) <= $max || end($lines) === '') {
            $lines[array_key_last($lines)] = $try;
        } elseif (count($lines) < $count) {
            $lines[] = $word;
        } else {
            $lines[array_key_last($lines)] = $try;
            break;
        }
    }
    return array_map(fn($line) => card_fit($line, $size, $max, $font), $lines);
}

function card_number(float $n): string
{
    foreach ([1e12 => 'T', 1e9 => 'B', 1e6 => 'M'] as $size => $unit) {
        if ($n >= $size) {
            return rtrim(rtrim(number_format($n / $size, 2), '0'), '.') . $unit;
        }
    }
    if ($n >= 1000) {
        return number_format($n);
    }
    return $n >= 1 || $n == 0 ? rtrim(rtrim(number_format($n, 2), '0'), '.') : sol_decimal($n, min(9, 3 - (int) floor(log10($n))));
}

function card_usd(float $n): string
{
    return $n > 0 && $n < 1 ? '$' . card_number($n) : ($n >= 1e6 ? '$' . card_number($n) : '$' . number_format($n, $n >= 10000 ? 0 : 2));
}

/** What a transaction card shows: the signer on the left, everyone else on the right, and at most three coins between them. */
function card_tx(string $id, array $facts): array
{
    $me = (string) ($facts['signers'][0] ?? $facts['fee_payer'] ?? '');
    $flows = $facts['flows'] ?? [];
    if (array_filter($flows, fn($f) => $f['from'] === $me || $f['to'] === $me) === [] && $flows !== []) {
        $me = $flows[0]['from'];
    }
    $lanes = [];
    $others = [];
    foreach ($flows as $f) {
        if ($f['from'] !== $me && $f['to'] !== $me) {
            continue;
        }
        $sent = $f['from'] === $me;
        $key = ($sent ? 'out' : 'in') . $f['mint'];
        $lanes[$key] ??= ['sent' => $sent, 'mint' => $f['mint'], 'symbol' => $f['mint'] === SOL_MINT ? 'SOL' : (token_meta($f['mint'])['symbol'] ?? 'tokens'), 'amount' => 0.0];
        $lanes[$key]['amount'] += (float) $f['amount'];
        $others[$sent ? $f['to'] : $f['from']] = true;
    }
    $lanes = array_values($lanes);
    $out = array_values(array_filter($lanes, fn($l) => $l['sent']));
    $in = array_values(array_filter($lanes, fn($l) => !$l['sent']));
    $names = api_labels([$me, ...array_keys($others)]);
    $name = fn(string $address) => $names[$address] ?? sol_short($address);
    $apps = array_values(array_unique(array_filter(array_column($facts['instructions'] ?? [], 'program'), fn($p) => !str_contains($p, '…') && !in_array($p, ['Compute Budget', 'System Program', 'Associated Token', 'SPL Token', 'Token-2022', 'Memo'], true))));
    $other = count($others) === 1 ? $name((string) array_key_first($others)) : ($apps[0] ?? count($others) . ' addresses');
    $list = fn(array $side) => card_number($side[0]['amount']) . ' ' . $side[0]['symbol'] . (count($side) > 1 ? ' and ' . (count($side) - 1) . ' more' : '');
    $title = match (true) {
        !$facts['success'] => 'This transaction failed',
        $out !== [] && $in !== [] => 'Swapped ' . $list($out) . ' for ' . $list($in),
        $out !== [] => 'Sent ' . $list($out) . ' to ' . $other,
        $in !== [] => 'Received ' . $list($in) . ' from ' . $other,
        $apps !== [] => 'Used ' . $apps[0],
        default => 'Transaction ' . sol_short($id),
    };
    $prices = api_prices(array_column(array_filter($lanes, fn($l) => $l['mint'] === SOL_MINT || token_meta($l['mint']) !== null), 'mint'));
    $worth = fn(array $side) => array_sum(array_map(fn($l) => $l['amount'] * ($prices[$l['mint']] ?? 0), $side));
    $value = max($worth($out), $worth($in));
    return [
        'title' => $title,
        'tag' => $facts['success'] ? 'Confirmed' : 'Failed',
        'bad' => !$facts['success'],
        'draw' => 'flow',
        'left' => $name($me),
        'right' => $others === [] ? ($apps[0] ?? 'Solana') : $other,
        'app' => count($others) !== 1 || isset($apps[0]) && $other === $apps[0],
        'lanes' => array_slice([...array_slice($out, 0, $in === [] ? 3 : 2), ...$in], 0, 3),
        'note' => $facts['success'] ? '' : (string) ($facts['why']['title'] ?? 'Nothing moved except the fee'),
        'stats' => array_filter(['Value today' => $value >= 0.01 ? card_usd($value) : '', 'Network fee' => $facts['fee'] . ' SOL', 'When (UTC)' => $facts['time'] ? gmdate('j M Y, H:i', (int) $facts['time']) : '', 'App' => $apps[0] ?? '']),
    ];
}

function card_wallet(string $id): ?array
{
    // its own allowance, so a busy link cannot use up a visitor's
    $body = api_address($id, 'card-' . $id)['body'];
    if (($body['ok'] ?? false) !== true) {
        return null;
    }
    $parts = [];
    if (($body['sol_usd'] ?? 0) > 0) {
        $parts[] = ['mint' => SOL_MINT, 'symbol' => 'SOL', 'usd' => $body['sol_usd']];
    }
    $known = array_filter($body['holdings'], fn($h) => $h['token']['known']);
    foreach ($known as $h) {
        if (($h['usd'] ?? 0) > 0) {
            // one wallet can keep the same token in several accounts
            $parts[$h['mint']] ??= ['mint' => $h['mint'], 'symbol' => $h['token']['symbol'], 'usd' => 0.0];
            $parts[$h['mint']]['usd'] += $h['usd'];
        }
    }
    usort($parts, fn($a, $b) => $b['usd'] <=> $a['usd']);
    $rest = array_sum(array_column(array_slice($parts, 4), 'usd'));
    $parts = array_slice($parts, 0, 4);
    if ($rest > 0) {
        $parts[] = ['mint' => '', 'symbol' => 'Other', 'usd' => $rest];
    }
    $last = $body['recent'][0]['time'] ?? null;
    $kind = $body['executable'] ? 'Program' : 'Wallet';
    $total = $body['total_usd'];
    $empty = (float) $body['sol'] === 0.0 && $parts === [];
    return [
        'title' => $body['name'] !== '' ? $body['name'] : $kind . ' ' . sol_short($id),
        'tag' => $body['risk'] !== null ? $body['risk']['title'] : $kind,
        'bad' => $body['risk'] !== null,
        'draw' => 'holdings',
        'big' => $empty ? 'Empty now' : ($total !== null ? card_usd($total) : card_number((float) $body['sol']) . ' SOL'),
        'under' => $empty ? 'no SOL or verified tokens left' : ($total !== null ? 'in SOL and verified tokens' : 'balance'),
        'parts' => $parts,
        'stats' => array_filter(['SOL balance' => card_number((float) $body['sol']) . ' SOL', 'Verified tokens' => count(array_unique(array_column($known, 'mint'))) . ($body['holding_count'] > count($body['holdings']) ? '+' : ''), 'Last active' => $last ? gmdate('j M Y', $last) : '', 'Address' => sol_short($id)]),
    ];
}

function card_token(string $id): array
{
    $view = token_view($id);
    $item = api_jup_get('https://lite-api.jup.ag/tokens/v2/search?query=' . rawurlencode($id), 60)[0] ?? [];
    $points = $view['known'] ? array_column(api_token_chart($id, '7d')['body']['points'] ?? [], 'c') : [];
    $price = $item['usdPrice'] ?? (end($points) ?: null);
    return [
        'title' => $view['known'] ? $view['name'] : 'Token ' . sol_short($id),
        'tag' => $view['known'] ? 'Verified token' : 'Unverified token',
        'bad' => !$view['known'],
        'draw' => 'price',
        'mint' => $id,
        'symbol' => $view['known'] ? $view['symbol'] : '?',
        'big' => is_numeric($price) && $view['known'] ? card_usd((float) $price) : '',
        'change' => count($points) > 1 && $points[0] > 0 ? 100 * (end($points) / $points[0] - 1) : null,
        'points' => $points,
        'stats' => array_filter(['Market cap' => is_numeric($item['mcap'] ?? null) ? card_usd((float) $item['mcap']) : '', 'Holders' => is_numeric($item['holderCount'] ?? null) ? number_format((int) $item['holderCount']) : '', 'Supply' => is_numeric($item['circSupply'] ?? null) ? card_number((float) $item['circSupply']) : '', 'Mint' => sol_short($id)]),
    ];
}

/** The pictures and numbers for one page. $card is the text the page's meta tags already use. */
function card_for(string $kind, string $id, array $card): array
{
    $card += ['tag' => $card['label'], 'bad' => false, 'draw' => 'home', 'stats' => []];
    if ($kind === 'tx') {
        $found = api_facts('tx', $id, api_rpc(null));
        return isset($found['facts']) ? card_tx($id, $found['facts']) : $card;
    }
    if ($kind === 'address' && sol_base58($id)) {
        return card_wallet($id) ?? $card;
    }
    if ($kind === 'token' && sol_base58($id)) {
        return card_token($id);
    }
    if ($kind === 'validator' && $card['subtitle'] !== og_default_card()['subtitle']) {
        [$stake, $commission] = explode(' · ', $card['subtitle']) + [1 => ''];
        $meta = validator_meta($id) ?? [];
        return ['draw' => 'validator', 'vote' => $id, 'big' => $stake, 'stats' => array_filter(['Commission' => rtrim(str_replace('commission', '', $commission)), 'Location' => ($meta['city'] ?? '') ?: ($meta['country'] ?? ''), 'Software' => $meta['client'] ?? '', 'Vote account' => sol_short($id)])] + $card;
    }
    if ($kind === 'block' && str_starts_with($card['title'], 'Block #')) {
        [$count, $when] = explode(' · ', $card['subtitle']) + [1 => ''];
        return ['title' => 'Block #' . number_format((int) $id), 'draw' => 'block', 'slot' => (int) $id, 'count' => number_format((int) $count), 'stats' => array_filter(['When' => $when, 'Epoch' => number_format(intdiv((int) $id, 432000))])] + $card;
    }
    return $card;
}

function card_draw_flow(Card $c, array $card): void
{
    $lanes = $card['lanes'];
    foreach ([[64, $card['left'], false], [916, $card['right'], $card['app']]] as [$x, $name, $app]) {
        $c->panel($x, 232, 220, 210);
        $app ? $c->app($x + 110, 312, 34) : $c->wallet($x + 110, 312, 34);
        $mono = str_contains($name, '…');
        $c->text(card_fit($name, 19, 190, $mono ? 'mono' : 'bold'), $x + 110, 388, 19, '#e8edf5', $mono ? 'mono' : 'bold', 'center');
    }
    if ($lanes === []) {
        $tone = $card['bad'] ? '#fb7185' : '#8b95a8';
        for ($x = 318; $x < 880; $x += 22) {
            $c->line([[$x, 337], [$x + 10, 337]], 3, $c->colour($tone, 0.5));
        }
        if ($card['bad']) {
            $c->disc(600, 337, 34, $c->colour('#1d2128'));
            $c->disc(600, 337, 27, $c->colour($tone));
            $c->line([[590, 327], [610, 347]], 5, $c->colour('#1d2128'));
            $c->line([[610, 327], [590, 347]], 5, $c->colour('#1d2128'));
            $c->text(card_fit($card['note'], 20, 540, 'text'), 600, 416, 20, '#e8edf5', 'text', 'center');
        }
        return;
    }
    $gap = [1 => 0, 2 => 104, 3 => 76][count($lanes)];
    foreach ($lanes as $i => $lane) {
        $y = 346 + ($i - (count($lanes) - 1) / 2) * $gap;
        $tone = $lane['sent'] ? '#fb7185' : '#34d399';
        $radius = count($lanes) === 3 ? 17 : 23;
        [$from, $to, $way] = $lane['sent'] ? [312, 884, 1] : [888, 316, -1];
        // the line gets stronger towards where the money lands
        for ($s = 0; $s < 40; $s++) {
            [$x1, $x2] = [$from + ($to - $from) * $s / 40, $from + ($to - $from) * ($s + 1) / 40 - $way * 0.34];
            $c->shape([$x1, $y - 1.5, $x2, $y - 1.5, $x2, $y + 1.5, $x1, $y + 1.5], $c->colour($tone, 0.06 + 0.8 * $s / 40));
        }
        $c->line([[$to - 11 * $way, $y - 9], [$to, $y], [$to - 11 * $way, $y + 9]], 3.5, $c->colour($tone));
        foreach ([0.3, 0.56, 0.82] as $n => $at) {
            $x = $from + ($to - $from) * $at;
            for ($t = 0; $t < 12; $t++) {
                $c->disc($x - $way * $t * $radius / 6, $y, $radius * (1 - $t / 15), $c->colour($tone, 0.045));
            }
            $c->coin($lane['mint'], $lane['symbol'], $x, $y, $radius * (0.8 + 0.1 * $n));
        }
        $text = card_fit(card_number($lane['amount']) . ' ' . $lane['symbol'], 22, 380);
        $word = $lane['sent'] ? 'Sent' : 'Received';
        $width = card_width($word, 17, 'text') + 9 + card_width($text, 22);
        $c->text($word, 600 - $width / 2, $y - $radius - 11, 17, $tone, 'text');
        $c->text($text, 600 + $width / 2, $y - $radius - 11, 22, '#e8edf5', 'bold', 'right');
    }
}

function card_draw_holdings(Card $c, array $card): void
{
    $c->text(card_fit($card['big'], 84, 560), 62, 340, 84, $card['bad'] ? '#fb7185' : '#34d399');
    $c->text($card['under'], 66, 384, 21, '#8b95a8', 'text');
    $total = array_sum(array_column($card['parts'], 'usd'));
    if ($total <= 0) {
        return;
    }
    [$x, $y] = [792, 326];
    $angle = -90.0;
    foreach ($card['parts'] as $i => $part) {
        $sweep = 360 * $part['usd'] / $total;
        // thin slices still show, and a small gap keeps the colours apart
        $end = $angle + max(1.2, $sweep - (count($card['parts']) > 1 ? 2.4 : 0));
        $points = [];
        for ($a = $angle; $a < $end; $a += 1) {
            array_push($points, $x + cos(deg2rad($a)) * 108, $y + sin(deg2rad($a)) * 108);
        }
        for ($a = $end; $a > $angle; $a -= 1) {
            array_push($points, $x + cos(deg2rad($a)) * 80, $y + sin(deg2rad($a)) * 80);
        }
        $c->shape($points, $c->colour(CARD_COLOURS[$i]));
        $angle += $sweep;

        $row = $y + 7 + ($i - (count($card['parts']) - 1) / 2) * 46;
        $c->disc(938, $row - 7, 5, $c->colour(CARD_COLOURS[$i]));
        $part['mint'] === '' ? $c->disc(970, $row - 7, 15, $c->colour('#3a4252')) : $c->coin($part['mint'], $part['symbol'], 970, $row - 7, 15);
        $c->text(card_fit($part['symbol'], 20, 82), 996, $row, 20, '#e8edf5');
        $c->text(round(100 * $part['usd'] / $total) . '%', 1136, $row, 19, '#8b95a8', 'mono', 'right');
    }
    $c->coin($card['parts'][0]['mint'] ?: SOL_MINT, $card['parts'][0]['symbol'], $x, $y, 36);
}

function card_draw_price(Card $c, array $card): void
{
    $c->coin($card['mint'], $card['symbol'], 108, 296, 44);
    $c->text(card_fit($card['symbol'], 30, 330), 176, 288, 30, '#8b95a8');
    if ($card['big'] !== '') {
        $c->text($card['big'], 174, 342, min(50, 50 * 310 / card_width($card['big'], 50)), '#e8edf5');
    }
    $up = ($card['change'] ?? 0) >= 0;
    $tone = $up ? '#34d399' : '#fb7185';
    if ($card['change'] !== null) {
        $text = ($up ? '+' : '−') . number_format(abs($card['change']), 1) . '% in 7 days';
        $c->box(64, 378, card_width($text, 19) + 32, 40, 20, $c->colour($tone, 0.16));
        $c->text($text, 80, 405, 19, $tone);
    }
    $values = $card['points'];
    if (count($values) < 2) {
        return;
    }
    $step = max(1, intdiv(count($values), 130));
    $values = array_values(array_filter($values, fn($i) => $i % $step === 0, ARRAY_FILTER_USE_KEY));
    [$low, $high] = [min($values), max($values)];
    $points = [];
    foreach ($values as $i => $v) {
        $points[] = [530 + 594 * $i / (count($values) - 1), 418 - 176 * ($high > $low ? ($v - $low) / ($high - $low) : 0.5)];
    }
    foreach (array_slice($points, 0, -1) as $i => [$x1, $y1]) {
        [$x2, $y2] = $points[$i + 1];
        foreach ([0, 1, 2, 3, 4, 5, 6, 7] as $band) {
            $fade = fn(float $y) => $y + (440 - $y) * $band / 8;
            $below = fn(float $y) => $y + (440 - $y) * ($band + 1) / 8;
            $c->shape([$x1, $fade($y1), $x2, $fade($y2), $x2, $below($y2) - 0.34, $x1, $below($y1) - 0.34], $c->colour($tone, 0.22 * (1 - $band / 8)));
        }
    }
    $c->line($points, 4, $c->colour($tone));
    [$x, $y] = end($points);
    $c->disc($x, $y, 14, $c->colour($tone, 0.25));
    $c->disc($x, $y, 7, $c->colour($tone));
    $c->text('Last 7 days', 1136, 226, 16, '#8b95a8', 'text', 'right');
}

function card_draw(array $card): Card
{
    $c = new Card();
    $c->box(0, 0, OG_WIDTH, OG_HEIGHT, 0.01, $c->colour('#1d2128'));

    $c->panel(64, 48, 44, 44, 13);
    $c->text('J', 86, 79, 25, '#34d399', 'bold', 'center');
    $c->text('Just Another Explorer', 124, 78, 22, '#e8edf5');
    $c->text('justanotherexplorer.com', 1136, 77, 17, '#8b95a8', 'mono', 'right');

    if ($card['draw'] === 'home') {
        $long = $card['title'] !== og_default_card()['title'];
        $y = 208;
        foreach (card_lines($card['title'], $long ? 48 : 68, 1000, 2) as $line) {
            $c->text($line, 62, $y, $long ? 48 : 68, '#e8edf5');
            $y += 58;
        }
        foreach (card_lines($card['subtitle'], 23, 900, 2, 'text') as $line) {
            $c->text($line, 66, $y - 8, 23, '#8b95a8', 'text');
            $y += 34;
        }
        card_draw_strip($c);
        return $c;
    }

    $tone = $card['bad'] ? '#fb7185' : '#34d399';
    $tag = card_width($card['tag'], 16) + 44;
    $c->box(1136 - $tag, 138, $tag, 36, 18, $c->colour($tone, 0.15));
    $c->disc(1136 - $tag + 18, 156, 4.5, $c->colour($tone));
    $c->text($card['tag'], 1136 - $tag + 30, 161.5, 16, $tone);
    $c->text(card_fit($card['title'], 34, 1030 - $tag), 63, 168, 34, '#e8edf5');

    match ($card['draw']) {
        'flow' => card_draw_flow($c, $card),
        'holdings' => card_draw_holdings($c, $card),
        'price' => card_draw_price($c, $card),
        'validator' => card_draw_validator($c, $card),
        'block' => card_draw_block($c, $card),
    };

    $c->box(64, 494, 1072, 1.4, 0.5, $c->colour('#ffffff', 0.1));
    $x = 64;
    foreach (array_slice($card['stats'], 0, 4, true) as $label => $value) {
        $c->text($label, $x, 536, 16, '#8b95a8', 'text');
        $c->text(card_fit((string) $value, 22, 248), $x, 568, 22, '#e8edf5');
        $x += 1072 / max(3, count($card['stats']));
    }
    return $c;
}

/** The homepage card's picture: a payment on its way. */
function card_draw_strip(Card $c): void
{
    foreach ([64, 996] as $x) {
        $c->panel($x, 418, 140, 140);
        $c->wallet($x + 70, 488, 36);
    }
    for ($s = 0; $s < 60; $s++) {
        [$x1, $x2] = [236 + 722 * $s / 60, 235.66 + 722 * ($s + 1) / 60];
        $c->shape([$x1, 486.3, $x2, 486.3, $x2, 489.7, $x1, 489.7], $c->colour('#34d399', 0.05 + 0.9 * $s / 60));
    }
    $c->line([[944, 476], [958, 488], [944, 500]], 4, $c->colour('#34d399'));
    foreach ([[340, 20], [500, 25], [664, 30], [836, 36]] as [$x, $radius]) {
        for ($t = 0; $t < 14; $t++) {
            $c->disc($x - $t * $radius / 5, 488, $radius * (1 - $t / 17), $c->colour('#34d399', 0.045));
        }
        $c->coin(SOL_MINT, 'SOL', $x, 488, $radius);
    }
}

function card_draw_validator(Card $c, array $card): void
{
    $logo = logo_resolve_validator($card['vote']);
    $c->panel(64, 236, 200, 200, 32);
    $c->round($logo['type'] === 'image/svg+xml' ? null : $logo['body'], $card['title'], 164, 336, 64);
    $c->text(card_fit(str_replace(' staked', '', $card['big']), 68, 820), 310, 350, 68, '#34d399');
    $c->text(str_contains($card['big'], 'staked') ? 'staked with this validator' : 'runs part of the Solana network', 314, 394, 21, '#8b95a8', 'text');
}

function card_draw_block(Card $c, array $card): void
{
    foreach ([[70, -2, 0.4], [288, -1, 0.7], [768, 1, 0.7], [986, 2, 0.4]] as [$x, $by, $strength]) {
        $c->box($x, 286, 144, 104, 22, $c->colour('#2a303b', $strength));
        $c->text(substr((string) ($card['slot'] + $by), -4), $x + 72, 346, 20, '#8b95a8', 'mono', 'center');
    }
    foreach ([214, 432, 712, 912] as $x) {
        $c->line([[$x + 14, 338], [$x + ($x === 432 ? 46 : 60), 338]], 4, $c->colour('#34d399', 0.4));
    }
    $c->panel(488, 236, 224, 204, 32);
    $c->text($card['count'], 600, 344, 52, '#34d399', 'bold', 'center');
    $c->text('transactions', 600, 382, 19, '#8b95a8', 'text', 'center');
}
