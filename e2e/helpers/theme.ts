import type { Page } from '@playwright/test';

// Start every page of this test in one theme. The default (no saved value) is Midnight Arena.
export type Theme = 'midnight' | 'daylight';
export const THEMES: readonly Theme[] = ['midnight', 'daylight'];
export const useTheme = (page: Page, theme: Theme) =>
  page.addInitScript((value) => localStorage.setItem('pocket-draft-theme', value), theme);
