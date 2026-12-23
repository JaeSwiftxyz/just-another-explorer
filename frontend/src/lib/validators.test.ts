import { describe, expect, it } from 'vitest';
import type { ValidatorInfo } from './api';
import { duration } from './format';
import { selectValidators } from './validators';

const v = (name: string, over: Partial<ValidatorInfo>) =>
  ({ name, vote: `${name}vote`, country: '', stake_sol: '1', share_pct: 1, commission: 0, uptime: null, delinquent: false, jito: false, ...over }) as ValidatorInfo;

const list = [
  v('Beta', { stake_sol: '5', commission: 10, country: 'Germany', uptime: 99 }),
  v('alpha', { stake_sol: '20', commission: 0, jito: true }),
  v('', { stake_sol: '1', delinquent: true, uptime: 100 }),
];
const base = { query: '', status: 'all', jito: false, sort: 'stake_sol', desc: true } as const;
const names = (over: object) => selectValidators(list, { ...base, ...over }).map((x) => x.name);

describe('selectValidators', () => {
  it('sorts numbers as numbers and names without case', () => {
    expect(names({})).toEqual(['alpha', 'Beta', '']);
    expect(names({ sort: 'commission', desc: false })).toEqual(['alpha', '', 'Beta']);
    expect(names({ sort: 'name', desc: false })).toEqual(['alpha', 'Beta', '']);
    expect(names({ sort: 'uptime' })).toEqual(['', 'Beta', 'alpha']);
  });
  it('filters by text, status and Jito', () => {
    expect(names({ query: 'germ' })).toEqual(['Beta']);
    expect(names({ query: 'ALPHAV' })).toEqual(['alpha']);
    expect(names({ status: 'delinquent' })).toEqual(['']);
    expect(names({ status: 'active', jito: true })).toEqual(['alpha']);
  });
});

describe('duration', () => {
  it('reads as days, hours and minutes', () => {
    expect(duration(90061)).toBe('1d 1h 1m');
    expect(duration(3720)).toBe('1h 2m');
    expect(duration(59)).toBe('0m');
  });
});
