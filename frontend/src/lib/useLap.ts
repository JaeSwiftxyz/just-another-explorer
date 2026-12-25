import { useEffect, useState } from 'react';
import { ApiRequestError, fetchLap, type LapFacts, type LapProgress } from './api';

/** Keeps asking until the server has read the whole wallet; each answer says how far it has got. An empty id waits. */
export function useLap(id: string) {
  const [state, setState] = useState<{ id: string; facts: LapFacts | null; progress: LapProgress | null; error: ApiRequestError | null }>({ id, facts: null, progress: null, error: null });
  const [run, setRun] = useState(0);
  useEffect(() => {
    let live = true;
    setState({ id, facts: null, progress: null, error: null });
    if (!id) return;
    void (async () => {
      let misses = 0;
      while (live) {
        try {
          const got = await fetchLap(id);
          if (!live) return;
          misses = 0;
          if (got.done) return setState({ id, facts: got, progress: null, error: null });
          setState({ id, facts: null, progress: got, error: null });
          await new Promise((done) => setTimeout(done, 600));
        } catch (e) {
          const error = e instanceof ApiRequestError ? e : new ApiRequestError(0, 'offline');
          // the server keeps its place, so one missed answer from a node is worth asking again
          if (error.status === 429 || error.status === 400 || ++misses > 3) {
            if (live) setState({ id, facts: null, progress: null, error });
            return;
          }
          await new Promise((done) => setTimeout(done, 1500));
        }
      }
    })();
    return () => {
      live = false;
    };
  }, [id, run]);
  return { ...(state.id === id ? state : { facts: null, progress: null, error: null }), retry: () => setRun(run + 1) };
}
