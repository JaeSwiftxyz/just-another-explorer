<?php
declare(strict_types=1);

$GLOBALS['sx_tests'] = 0;
$GLOBALS['sx_failures'] = 0;

function test(string $name, callable $fn): void
{
    $GLOBALS['sx_tests']++;
    try {
        $fn();
        fwrite(STDOUT, "ok   {$name}\n");
    } catch (Throwable $e) {
        $GLOBALS['sx_failures']++;
        fwrite(STDERR, "FAIL {$name}\n     " . $e->getMessage() . "\n");
    }
}

function assert_same(mixed $expected, mixed $actual, string $message = ''): void
{
    if ($expected !== $actual) {
        $label = $message !== '' ? $message . ': ' : '';
        throw new RuntimeException($label . 'expected ' . var_export($expected, true) . ', got ' . var_export($actual, true));
    }
}

function assert_true(bool $actual, string $message = ''): void
{
    assert_same(true, $actual, $message);
}

function assert_contains(string $needle, string $haystack, string $message = ''): void
{
    if (!str_contains($haystack, $needle)) {
        throw new RuntimeException(($message ?: 'contains') . ': missing ' . var_export($needle, true));
    }
}

function assert_not_contains(string $needle, string $haystack, string $message = ''): void
{
    if (str_contains($haystack, $needle)) {
        throw new RuntimeException(($message ?: 'not contains') . ': unexpectedly found ' . var_export($needle, true));
    }
}

function assert_not_empty(mixed $actual, string $message = ''): void
{
    if (empty($actual)) {
        throw new RuntimeException($message ?: 'expected non-empty');
    }
}

function assert_greater_than(int $floor, int $actual, string $message = ''): void
{
    if ($actual <= $floor) {
        throw new RuntimeException(($message ?: 'greater than') . ': expected > ' . $floor . ', got ' . $actual);
    }
}

function fixture(string $name): array
{
    $file = __DIR__ . '/fixtures/' . $name;
    return json_decode((string) file_get_contents($file), true) ?? [];
}

$GLOBALS['SX_CACHE'] = sys_get_temp_dir() . '/sx-test-' . bin2hex(random_bytes(4));
putenv('SX_CACHE=' . $GLOBALS['SX_CACHE']);
putenv('SX_LLM_FILE=' . $GLOBALS['SX_CACHE'] . '/llm.json');
@mkdir($GLOBALS['SX_CACHE'], 0775, true);
file_put_contents($GLOBALS['SX_CACHE'] . '/llm.json', json_encode(['api_key' => 'test-key']));
register_shutdown_function(static function (): void {
    if (getenv('SX_KEEP')) {
        return;
    }
    $dir = $GLOBALS['SX_CACHE'];
    if (!is_dir($dir)) {
        return;
    }
    $it = new RecursiveIteratorIterator(new RecursiveDirectoryIterator($dir, FilesystemIterator::SKIP_DOTS), RecursiveIteratorIterator::CHILD_FIRST);
    foreach ($it as $entry) {
        $entry->isDir() ? rmdir($entry->getPathname()) : unlink($entry->getPathname());
    }
    rmdir($dir);
});

$GLOBALS['sx_price_fetcher'] = static fn(string $url): ?array => [];
$GLOBALS['sx_history_fetcher'] = static fn(string $url): ?array => [];

const SIG = '5VERv8NMvzbJMEkV8xnrLkEaWRtSz9CosKDYjCJjBRnbJLgp8uirBgmQpjKhoR4tjF3ZpRzrFmBV6UjKdiSZkQUW';
const ADDR = 'JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4';

foreach (['solana', 'rpc', 'facts', 'limits', 'explain', 'routes', 'meta', 'logo', 'logos', 'validators', 'api', 'share', 'cards', 'known', 'extras', 'home', 'app', 'insight', 'visual', 'care', 'checklist', 'learn', 'story', 'swap', 'nfts', 'perps', 'live', 'pnl', 'precheck', 'alerts', 'ledger', 'clean', 'market', 'past', 'names', 'stake', 'lap', 'stocks', 'city', 'seo'] as $module) {
    $file = __DIR__ . '/../lib/' . $module . '.php';
    if (is_file($file)) {
        require_once $file;
    }
}

foreach (glob(__DIR__ . '/*-test.php') ?: [] as $file) {
    require $file;
}

fwrite(STDOUT, sprintf("\n%d tests, %d failures\n", $GLOBALS['sx_tests'], $GLOBALS['sx_failures']));
exit($GLOBALS['sx_failures'] === 0 ? 0 : 1);
