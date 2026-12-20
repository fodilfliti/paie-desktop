import { useEffect, useState } from 'react';
import { countPendingPayChanges } from './payChanges';

/** Number of workers whose RH edits are not yet confirmed for payroll. Polls lightly. */
export function usePendingPayCount(refreshKey?: unknown): number {
  const [count, setCount] = useState(0);
  useEffect(() => {
    let cancelled = false;
    const load = () => {
      void countPendingPayChanges().then((n) => {
        if (!cancelled) setCount(n);
      });
    };
    load();
    const tick = window.setInterval(load, 20_000);
    return () => {
      cancelled = true;
      window.clearInterval(tick);
    };
  }, [refreshKey]);
  return count;
}
