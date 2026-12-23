import { apiErrorMessage, type ApiRequestError } from '../lib/api';

export default function ErrorPanel({ error, onRetry }: { error: ApiRequestError; onRetry?: () => void }) {
  return (
    <div className="neu-raised panel" role="alert">
      <p>{apiErrorMessage(error.code, error.status)}</p>
      {onRetry && (
        <button type="button" className="neu-raised neu-press button" onClick={onRetry}>
          Try again
        </button>
      )}
    </div>
  );
}
