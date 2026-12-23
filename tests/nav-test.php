<?php
declare(strict_types=1);

test('the header never clips or traps the wallet dialog and search menu inside it', function (): void {
    $css = (string) file_get_contents(__DIR__ . '/../frontend/src/styles/theme.css');
    preg_match_all('/^\.nav\s*\{[^}]*\}/m', $css, $rules);
    assert_not_empty($rules[0]);
    foreach ($rules[0] as $rule) {
        assert_same(0, preg_match('/(clip-path|overflow\s*:\s*hidden|(?<!-)transform|contain\s*:|(?<!backdrop-)filter\s*:|backdrop-filter\s*:(?!\s*none))/', $rule), $rule);
    }
});
