import { describe, expect, it } from 'vitest';
import { detectId } from './detect';

const SIG = '5VERv8NMvzbJMEkV8xnrLkEaWRtSz9CosKDYjCJjBRnbJLgp8uirBgmQpjKhoR4tjF3ZpRzrFmBV6UjKdiSZkQUW';

describe('detectId', () => {
  it('detects tx, address, slot and unknown', () => {
    expect(detectId('  ' + SIG + ' ').type).toBe('tx');
    expect(detectId('JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4').type).toBe('address');
    expect(detectId('481609000').type).toBe('block');
    expect(detectId('jae.sol').type).toBe('unknown');
    expect(detectId('not-an-id').type).toBe('unknown');
  });
});
