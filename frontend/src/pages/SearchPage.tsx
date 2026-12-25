import { Link, Navigate, useSearchParams } from 'react-router-dom';
import PageTransition from '../components/PageTransition';
import SearchBox from '../components/SearchBox';
import Skeleton from '../components/Skeleton';
import { apiErrorMessage, fetchName } from '../lib/api';
import { detectId } from '../lib/detect';
import { isName } from '../lib/names';
import { useFetch } from '../lib/useFetch';

function Name({ asked }: { asked: string }) {
  const { data, error } = useFetch(() => fetchName(asked), [asked]);
  if (error) return <p role="alert">{apiErrorMessage(error.code, error.status)}</p>;
  if (!data) return <Skeleton lines={2} />;
  if (!data.paused) return <Navigate replace to={`/address/${data.address}`} />;
  return (
    <>
      <p>
        <strong>{asked}</strong> cannot be looked up yet. In autumn 2026 the old .sol names became .sns, and .sol names are switched off until their new system starts. The new {asked} could point somewhere else, so do not send money to it for now.
      </p>
      <p>
        The older name, now <strong>{data.name}</strong>, points to this wallet:
      </p>
      <p>
        <Link to={`/address/${data.address}`} className="hl address mono alert-address">
          {data.address}
        </Link>
      </p>
    </>
  );
}

export default function SearchPage() {
  const [params] = useSearchParams();
  const asked = (params.get('q') ?? '').trim();
  const { type, id } = detectId(asked);
  if (type !== 'unknown') return <Navigate replace to={`/${type}/${id}`} />;

  return (
    <PageTransition>
      <div className="neu-raised panel">
        <h1>Search</h1>
        {isName(asked) ? <Name asked={asked} /> : <p role="alert">{apiErrorMessage('unknown', 400)}</p>}
        <SearchBox />
      </div>
    </PageTransition>
  );
}
