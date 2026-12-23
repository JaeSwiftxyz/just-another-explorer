import { useCallback, useEffect, useState } from 'react';
import { ApiRequestError } from './api';

interface State<T> {
  deps: unknown[];
  data: T | null;
  error: ApiRequestError | null;
  loading: boolean;
}

const same = (a: unknown[], b: unknown[]) => a.length === b.length && a.every((v, i) => Object.is(v, b[i]));

/** reload() keeps the last data; a change of deps drops it. Late answers are ignored. */
export function useFetch<T>(loader: () => Promise<T>, deps: unknown[]) {
  const [tick, setTick] = useState(0);
  const [state, setState] = useState<State<T>>({ deps, data: null, error: null, loading: true });

  useEffect(() => {
    let live = true;
    // with data on screen the old error stays until the next answer, so polling does not flicker
    setState((s) =>
      same(s.deps, deps)
        ? { ...s, error: s.data ? s.error : null, loading: true }
        : { deps, data: null, error: null, loading: true },
    );
    loader().then(
      (data) => live && setState({ deps, data, error: null, loading: false }),
      (e: unknown) => {
        if (!live) return;
        const error = e instanceof ApiRequestError ? e : new ApiRequestError(0, 'offline');
        setState((s) => ({ ...s, error, loading: false }));
      },
    );
    return () => {
      live = false;
    };
  }, [...deps, tick]);

  const reload = useCallback(() => setTick((t) => t + 1), []);
  // the render before the effect runs must not show the previous id's data
  const current = same(state.deps, deps);
  return {
    data: current ? state.data : null,
    error: current ? state.error : null,
    loading: current ? state.loading : true,
    reload,
  };
}
