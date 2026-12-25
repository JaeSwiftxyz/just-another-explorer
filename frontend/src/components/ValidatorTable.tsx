import { useState } from 'react';
import { Link } from 'react-router-dom';
import type { ValidatorInfo } from '../lib/api';
import { formatCompact, shortId } from '../lib/format';
import { selectValidators, type SortKey, type ValidatorView } from '../lib/validators';
import Monogram from './Monogram';

const COLUMNS: [SortKey, string][] = [
  ['name', 'Validator'],
  ['stake_sol', 'Stake'],
  ['share_pct', 'Share'],
  ['commission', 'Commission'],
  ['uptime', 'Uptime'],
];
const PAGE = 25;
const MORE = 100;

export default function ValidatorTable({ validators }: { validators: ValidatorInfo[] }) {
  const [view, setView] = useState<ValidatorView>({ query: '', status: 'all', jito: false, sort: 'stake_sol', desc: true });
  const [limit, setLimit] = useState(PAGE);
  const rows = selectValidators(validators, view);

  function change(next: Partial<ValidatorView>) {
    setView((v) => ({ ...v, ...next }));
    setLimit(PAGE);
  }

  return (
    <>
      <div className="filters">
        <input
          type="search"
          className="neu-inset"
          aria-label="Filter validators by name, vote account or country"
          placeholder="Name, vote account or country"
          value={view.query}
          onChange={(e) => change({ query: e.target.value })}
        />
        <select
          className="theme-select"
          aria-label="Status"
          value={view.status}
          onChange={(e) => change({ status: e.target.value as ValidatorView['status'] })}
        >
          <option value="all">All statuses</option>
          <option value="active">Active</option>
          <option value="delinquent">Delinquent</option>
        </select>
        <label className="check">
          <input type="checkbox" checked={view.jito} onChange={(e) => change({ jito: e.target.checked })} /> Jito only
        </label>
        <span className="muted small" role="status">
          {rows.length} shown
        </span>
      </div>

      <div className="neu-raised card table-card" role="region" aria-label="Validators" tabIndex={0}>
        <table>
          <thead>
            <tr>
              {COLUMNS.map(([key, label]) => (
                <th key={key} scope="col" aria-sort={view.sort === key ? (view.desc ? 'descending' : 'ascending') : undefined}>
                  <button
                    type="button"
                    className="sort label"
                    onClick={() => change({ sort: key, desc: view.sort === key ? !view.desc : key !== 'name' && key !== 'commission' })}
                  >
                    {label}
                    {view.sort === key && <span aria-hidden="true">{view.desc ? ' ↓' : ' ↑'}</span>}
                  </button>
                </th>
              ))}
              <th scope="col" className="label">
                Status
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.slice(0, limit).map((v) => (
              <tr key={v.vote}>
                <td>
                  <Link to={`/validator/${v.vote}`} className="row validator-link">
                    {v.logo ? (
                      <img src={v.logo} alt="" width={20} height={20} className="token-logo" loading="lazy" />
                    ) : (
                      <Monogram text={v.name || v.vote} seed={v.vote} size={20} />
                    )}
                    <span>{v.name || shortId(v.vote)}</span>
                  </Link>
                </td>
                <td>{formatCompact(Number(v.stake_sol))} SOL</td>
                <td>{v.share_pct.toFixed(2)}%</td>
                <td>{v.commission}%</td>
                <td>{v.uptime === null ? '—' : `${v.uptime.toFixed(2)}%`}</td>
                <td>
                  <span className="status">
                    <span className="dot" style={{ background: v.delinquent ? 'var(--down)' : 'var(--up)' }} aria-hidden="true" />
                    {v.delinquent ? 'Delinquent' : 'Active'}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {rows.length > limit && (
        <button type="button" className="button" onClick={() => setLimit(limit + MORE)}>
          Show {Math.min(MORE, rows.length - limit)} more
        </button>
      )}
    </>
  );
}
