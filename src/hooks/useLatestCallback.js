import { useCallback, useLayoutEffect, useRef } from 'react';

// Subscriptions keep their identity while calling the latest committed implementation.
export function useLatestCallback(callback) {
  const latest = useRef(callback);
  useLayoutEffect(() => { latest.current = callback; }, [callback]);
  return useCallback((...args) => latest.current(...args), []);
}
