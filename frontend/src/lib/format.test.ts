import { describe, expect, it } from 'vitest';
import { formatCompact, formatUsd, pct, shortId, timeAgo, utcTime } from './format';

describe('format', () => {
  it('shortens long ids only', () => {
    expect(shortId('SMPLecHnA4p5pWqF4h6C8H8p4Z5rN1a1dZ4hW6q4N8v')).toBe('SMPLecH…q4N8v');
    expect(shortId('mint1')).toBe('mint1');
  });
  it('formats money and counts', () => {
    expect(formatUsd(null)).toBe('—');
    expect(formatUsd(0.004)).toBe('<$0.01');
    expect(formatUsd(1234567890)).toBe('$1.23B');
    expect(formatCompact(1500)).toBe('1.5K');
  });
  it('formats percentages', () => {
    expect(pct(3.6219)).toBe('+3.6%');
    expect(pct(-0.02)).toBe('-0.0%');
    expect(pct(null)).toBe('—');
  });
  it('formats relative time', () => {
    expect(timeAgo(1000, 1_000_000 + 59_000)).toBe('just now');
    expect(timeAgo(1000, 1_000_000 + 120_000)).toBe('2m ago');
  });
});

it('utcTime formats unix seconds', () => {
  expect(utcTime(0)).toBe('1970-01-01 00:00:00 UTC');
  expect(utcTime(1_700_000_000)).toBe('2023-11-14 22:13:20 UTC');
});
