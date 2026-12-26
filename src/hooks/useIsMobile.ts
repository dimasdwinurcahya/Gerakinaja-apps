import { useSyncExternalStore } from 'react';

const QUERY = '(max-width: 767.98px)';

/** True while the viewport is narrower than the 768px desktop breakpoint. */
export function useIsMobile() {
  return useSyncExternalStore(
    (cb) => {
      const mq = window.matchMedia(QUERY);
      mq.addEventListener('change', cb);
      return () => mq.removeEventListener('change', cb);
    },
    () => window.matchMedia(QUERY).matches,
    () => false,
  );
}
