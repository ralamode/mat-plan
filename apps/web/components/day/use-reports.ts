'use client';

import { useCallback, useState } from 'react';

/**
 * Values that rows report to the part that reads them, by key; `undefined` drops one (PERF-3). One
 * helper for every such report: a set table's messages and shown state (by set, 1a) and the day's
 * shown state (by row key, 1b). The setter is stable, since each row's effect depends on it, and a
 * report that changes nothing re-renders nothing.
 */
export function useReports<K, V>() {
  const [byKey, setByKey] = useState<ReadonlyMap<K, V>>(() => new Map());
  const report = useCallback(
    (key: K, value: V | undefined) =>
      setByKey((was) => {
        if (was.get(key) === value) return was;
        const next = new Map(was);
        if (value === undefined) next.delete(key);
        else next.set(key, value);
        return next;
      }),
    [],
  );
  return [byKey, report] as const;
}
