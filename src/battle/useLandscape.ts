import { useSyncExternalStore } from 'react';

// Wide, short windows get the landscape board (battle.css); everything else is the phone portrait grid.
export const LANDSCAPE = '(min-width: 900px) and (min-aspect-ratio: 4 / 3)';

const subscribe = (notify: () => void) => {
  const query = window.matchMedia(LANDSCAPE);
  query.addEventListener('change', notify);
  return () => query.removeEventListener('change', notify);
};

export const useLandscape = () => useSyncExternalStore(subscribe, () => window.matchMedia(LANDSCAPE).matches);
