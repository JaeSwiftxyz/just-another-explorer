import { describe, expect, it } from 'vitest';
import { base58, base64ToBytes, fromRawAmount, toRawAmount } from './swap';

describe('swap amounts', () => {
  it('turns typed amounts into raw units without floats', () => {
    expect(toRawAmount('1', 9)).toBe('1000000000');
    expect(toRawAmount('4.0926', 9)).toBe('4092600000');
    expect(toRawAmount('0.000000001', 9)).toBe('1');
    expect(toRawAmount('12.5', 6)).toBe('12500000');
  });
  it('rejects empty, zero, junk and too many decimals', () => {
    for (const bad of ['', '.', '0', '0.0', 'abc', '1.2.3', '0.1234567', '-1']) expect(toRawAmount(bad, 6)).toBeNull();
  });
  it('formats raw units back readably', () => {
    expect(fromRawAmount('4092600000', 9)).toBe('4.0926');
    expect(fromRawAmount('60238000', 6)).toBe('60.238');
    expect(fromRawAmount('1000000000000', 6)).toBe('1,000,000');
    expect(fromRawAmount('5', 6)).toBe('0.000005');
  });
  it('encodes signatures and decodes transactions', () => {
    expect(base58(new Uint8Array([0, 1]))).toBe('12');
    expect(base58(new Uint8Array([255]))).toBe('5Q');
    expect(Array.from(base64ToBytes(btoa('abc')))).toEqual([97, 98, 99]);
  });
});
