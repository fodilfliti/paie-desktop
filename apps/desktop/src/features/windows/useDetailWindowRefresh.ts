import { useEffect, useRef } from 'react';
import {
  EV_DATA_CHANGED,
  EV_DETAIL_CLOSED,
  isDetailWindow,
  listenHere,
} from './detailEvents';

const COALESCE_MS = 250;

/**
 * Main window: re-run `onRefresh` when a detail window saves or closes.
 * Bursts of events collapse into one reload.
 */
export function useDetailWindowRefresh(onRefresh: () => void): void {
  const cb = useRef(onRefresh);
  cb.current = onRefresh;

  useEffect(() => {
    if (isDetailWindow()) return;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const fire = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        timer = null;
        cb.current();
      }, COALESCE_MS);
    };
    const offs = [listenHere(EV_DATA_CHANGED, fire), listenHere(EV_DETAIL_CLOSED, fire)];
    return () => {
      if (timer) clearTimeout(timer);
      for (const p of offs) void p.then((off) => off());
    };
  }, []);
}
