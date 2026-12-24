// The two themes. Midnight Arena is the default for everyone, whatever the system setting says; Daylight
// Sky is the choice on Home. tokens.css reads data-theme on <html>. The choice is kept in localStorage;
// storage can be missing or blocked (private mode), so every access is guarded.
// index.html repeats this before the first paint.

export type ThemeChoice = 'midnight' | 'daylight';
export const THEME_KEY = 'pocket-draft-theme';
export const THEME_CHOICES: readonly ThemeChoice[] = ['midnight', 'daylight'];
/** The browser chrome colour: the top of each page gradient (tokens.css --page-a). */
export const THEME_COLOUR: Record<ThemeChoice, string> = { midnight: '#080c2e', daylight: '#8fd0ff' };

export function readTheme(): ThemeChoice {
  try {
    const v = localStorage.getItem(THEME_KEY);
    // 'light' is the value the old Light / Dark / Auto control saved.
    return v === 'daylight' || v === 'light' ? 'daylight' : 'midnight';
  } catch {
    return 'midnight';
  }
}

export function applyTheme(choice: ThemeChoice) {
  document.documentElement.setAttribute('data-theme', choice);
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', THEME_COLOUR[choice]);
}

export function saveTheme(choice: ThemeChoice) {
  applyTheme(choice);
  try {
    localStorage.setItem(THEME_KEY, choice);
  } catch {
    // Not persisted; the choice still holds for this page.
  }
}
