import { Navigate, useSearchParams } from 'react-router-dom';
import PageTransition from '../components/PageTransition';
import SearchBox from '../components/SearchBox';
import { apiErrorMessage } from '../lib/api';
import { detectId } from '../lib/detect';

export default function SearchPage() {
  const [params] = useSearchParams();
  const { type, id } = detectId(params.get('q') ?? '');
  if (type !== 'unknown') return <Navigate replace to={`/${type}/${id}`} />;

  return (
    <PageTransition>
      <div className="neu-raised panel">
        <h1>Search</h1>
        <p role="alert">{apiErrorMessage('unknown', 400)}</p>
        <SearchBox />
      </div>
    </PageTransition>
  );
}
