import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';

type Result<T> = { key: string; revision: number } & (
  { status: 'ready'; data: T } | { status: 'error'; data?: never }
);

export function useResource<T>(
  key: string | null,
  online: boolean,
  read: (signal: AbortSignal) => Promise<T>,
  {
    enabled = true,
    fresh = false,
    reuse = false,
    timeout,
  }: { enabled?: boolean; fresh?: boolean; reuse?: boolean; timeout?: number } = {},
) {
  const [state, setState] = useState<{ revision: number; minimum: number; result?: Result<T> }>({
    revision: 0,
    minimum: 0,
  });
  const { revision, minimum, result } = state;
  const cached =
    reuse && result?.status === 'ready' && result.key === key && result.revision === revision;
  const retry = useCallback(
    () =>
      setState((state) => ({
        ...state,
        revision: state.revision + 1,
        minimum: state.revision + 1,
      })),
    [],
  );
  const poll = useCallback(
    () => setState((state) => ({ ...state, revision: state.revision + 1 })),
    [],
  );
  const update = useCallback(
    (apply: (data: T) => T) => {
      setState((state) => {
        const { result } = state;
        if (!key || result?.key !== key || result.status !== 'ready') return state;
        const revision = state.revision + 1;
        return {
          ...state,
          revision,
          result: { key, revision, status: 'ready', data: apply(result.data) },
        };
      });
    },
    [key],
  );
  useEffect(() => {
    if (!key || !online || !enabled || cached) return;
    const controller = new AbortController();
    const finish = (result: Result<T>) =>
      setState((state) => (state.revision === revision ? { ...state, result } : state));
    const timer =
      timeout === undefined
        ? undefined
        : window.setTimeout(() => {
            controller.abort();
            finish({ key, revision, status: 'error' });
          }, timeout);
    void Promise.resolve()
      .then(() => read(controller.signal))
      .then(
        (data) => {
          window.clearTimeout(timer);
          if (!controller.signal.aborted) finish({ key, revision, status: 'ready', data });
        },
        () => {
          window.clearTimeout(timer);
          if (!controller.signal.aborted) finish({ key, revision, status: 'error' });
        },
      );
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [key, online, enabled, cached, read, revision, timeout]);

  const current =
    result?.key === key && (!fresh || (online && result.revision >= minimum)) ? result : undefined;
  return {
    data: current?.data,
    error: online && current?.revision === revision && current?.status === 'error',
    retry,
    poll,
    update,
  };
}

function subscribe(listener: () => void) {
  window.addEventListener('online', listener);
  window.addEventListener('offline', listener);
  return () => {
    window.removeEventListener('online', listener);
    window.removeEventListener('offline', listener);
  };
}

export function useOnline() {
  return useSyncExternalStore(subscribe, () => navigator.onLine !== false);
}
