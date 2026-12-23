import type { ValidatorInfo } from './api';

export type SortKey = 'name' | 'stake_sol' | 'share_pct' | 'commission' | 'uptime';

export interface ValidatorView {
  query: string;
  status: 'all' | 'active' | 'delinquent';
  jito: boolean;
  sort: SortKey;
  desc: boolean;
}

export function selectValidators(list: ValidatorInfo[], view: ValidatorView): ValidatorInfo[] {
  const query = view.query.trim().toLowerCase();
  const direction = view.desc ? -1 : 1;
  return list
    .filter(
      (v) =>
        (view.status === 'all' || v.delinquent === (view.status === 'delinquent')) &&
        (!view.jito || v.jito) &&
        (query === '' || [v.name, v.vote, v.country].some((field) => field.toLowerCase().includes(query))),
    )
    .sort((a, b) => {
      if (view.sort !== 'name') return (Number(a[view.sort] ?? -1) - Number(b[view.sort] ?? -1)) * direction;
      // unnamed validators stay at the bottom either way
      if (!a.name || !b.name) return Number(!a.name) - Number(!b.name);
      return a.name.localeCompare(b.name, 'en', { sensitivity: 'base' }) * direction;
    });
}
