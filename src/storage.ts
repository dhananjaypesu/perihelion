// localStorage throws in some private-browsing modes; a lost high score
// isn't worth crashing over.
const PREFIX = 'perihelion:';

export function load(key: string): string | null {
  try {
    return localStorage.getItem(PREFIX + key);
  } catch {
    return null;
  }
}

export function save(key: string, value: string): void {
  try {
    localStorage.setItem(PREFIX + key, value);
  } catch {
    // ignore
  }
}
