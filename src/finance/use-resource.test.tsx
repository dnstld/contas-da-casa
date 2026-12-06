import { act, renderHook, waitFor } from '@testing-library/react';
import { expect, it } from 'vitest';
import { deferred } from '../../test/authMock';
import { useResource } from './use-resource';

it('ignores a late result after switching wallets, even when the transport delivers after abort', async () => {
  const old = deferred<string>();
  const next = deferred<string>();
  const { result, rerender } = renderHook(({ key, read }) => useResource(key, true, read), {
    initialProps: { key: 'old-wallet', read: () => old.promise },
  });

  rerender({ key: 'next-wallet', read: () => next.promise });
  expect(result.current.data).toBeUndefined();
  await act(() => next.resolve('Next wallet'));
  await waitFor(() => expect(result.current.data).toBe('Next wallet'));
  await act(() => old.resolve('Old wallet'));
  expect(result.current.data).toBe('Next wallet');
});

it('keeps a confirmed write while discarding an earlier read of the same wallet', async () => {
  const stale = deferred<string>();
  const latest = deferred<string>();
  const reads = [Promise.resolve('Original'), stale.promise, latest.promise];
  const read = () => reads.shift()!;
  const { result } = renderHook(() => useResource('wallet', true, read));
  await waitFor(() => expect(result.current.data).toBe('Original'));

  act(() => result.current.poll());
  await waitFor(() => expect(reads).toHaveLength(1));
  act(() => result.current.update(() => 'Saved'));
  expect(result.current.data).toBe('Saved');

  await act(() => stale.resolve('Original'));
  expect(result.current.data).toBe('Saved');
  await act(() => latest.resolve('Revalidated'));
  expect(result.current.data).toBe('Revalidated');
});

it('reuses a successful read when re-enabled and refetches an invalidated resource', async () => {
  let reads = 0;
  const read = async () => ++reads;
  const { result, rerender } = renderHook(
    ({ enabled }) => useResource('wallet', true, read, { enabled, fresh: true, reuse: true }),
    { initialProps: { enabled: false } },
  );
  expect(reads).toBe(0);
  rerender({ enabled: true });
  await waitFor(() => expect(result.current.data).toBe(1));
  rerender({ enabled: false });
  rerender({ enabled: true });
  expect(reads).toBe(1);
  expect(result.current.data).toBe(1);

  rerender({ enabled: false });
  act(() => result.current.retry());
  expect(reads).toBe(1);
  expect(result.current.data).toBeUndefined();
  rerender({ enabled: true });
  await waitFor(() => expect(result.current.data).toBe(2));
});
