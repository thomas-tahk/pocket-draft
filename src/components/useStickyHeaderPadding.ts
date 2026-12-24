import { useEffect } from 'react';

// A sticky header hides whatever keyboard focus scrolls to under it: keep the page's scroll padding
// as tall as the header really is (it wraps to 200px on a phone), while this screen is shown.
export function useStickyHeaderPadding() {
  useEffect(() => {
    const header = document.querySelector<HTMLElement>('.screen-header');
    if (!header) return;
    const root = document.documentElement;
    const apply = () => {
      const height = Math.ceil(header.getBoundingClientRect().height);
      root.style.setProperty('scroll-padding-top', `${height + 12}px`);
      root.style.setProperty('--header-h', `${height}px`);
    };
    apply();
    const watcher = new ResizeObserver(apply);
    watcher.observe(header);
    return () => {
      watcher.disconnect();
      root.style.removeProperty('scroll-padding-top');
      root.style.removeProperty('--header-h');
    };
  }, []);
}
