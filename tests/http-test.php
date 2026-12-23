<?php
declare(strict_types=1);

/** Runs $fn against PHP's built-in server with $script answering every request. */
function with_server(string $script, callable $fn): void
{
    $socket = stream_socket_server('tcp://127.0.0.1:0');
    $address = stream_socket_get_name($socket, false);
    fclose($socket);
    $null = ['file', '/dev/null', 'w'];
    $server = proc_open([PHP_BINARY, '-S', $address, $script], [1 => $null, 2 => $null], $pipes);
    try {
        for ($i = 0; $i < 100 && !($up = @stream_socket_client('tcp://' . $address)); $i++) {
            usleep(50000);
        }
        assert_true((bool) $up, 'test server started');
        fclose($up);
        $fn('http://' . $address);
    } finally {
        proc_terminate($server);
        proc_close($server);
    }
}

test('unknown api paths answer JSON 404', function (): void {
    with_server(dirname(__DIR__) . '/index.php', function (string $base): void {
        foreach (['/explorer/api/foo', '/explorer/api/tx/a%2Fb'] as $path) {
            $handle = curl_init($base . $path);
            curl_setopt($handle, CURLOPT_RETURNTRANSFER, true);
            assert_same('{"ok":false,"error":"not-found"}', curl_exec($handle), $path);
            assert_same(404, curl_getinfo($handle, CURLINFO_RESPONSE_CODE), $path);
            assert_same('application/json', curl_getinfo($handle, CURLINFO_CONTENT_TYPE), $path);
        }
    });
});

test('http 401 and 403 are transport failures even with a json-rpc body', function (): void {
    $script = rpc_cache_dir() . '/refuse.php';
    file_put_contents($script, '<?php http_response_code((int) substr($_SERVER["REQUEST_URI"], 1)); echo \'{"error":{"code":-32602,"message":"blocked"}}\';');
    with_server($script, function (string $base): void {
        assert_same(['error' => 'forbidden'], rpc_http($base . '/401', []));
        assert_same(['error' => 'forbidden'], rpc_http($base . '/403', []));
    });
});

test('the writer gives up at the configured timeout', function (): void {
    $script = rpc_cache_dir() . '/slow.php';
    file_put_contents($script, '<?php sleep(3); echo \'{"choices":[{"message":{"content":"late"}}]}\';');
    with_server($script, function (string $base): void {
        assert_same(['error' => 'llm-error'], llm_send('hi', ['api_key' => 'k', 'base_url' => $base, 'timeout' => 1]));
    });
});
