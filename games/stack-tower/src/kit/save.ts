// KIT CORE. Saved progress and settings in localStorage. Each game has its own origin in the hub,
// so keys never collide; the game id prefix keeps them apart on a shared dev server too.
// Storage can be missing or full (private mode, quota): every call fails soft.

export class Store<T extends object> {
  constructor(private readonly key: string, private readonly defaults: T) {}

  load(): T {
    try {
      const raw = localStorage.getItem(this.key);
      return raw ? { ...this.defaults, ...(JSON.parse(raw) as Partial<T>) } : { ...this.defaults };
    } catch {
      return { ...this.defaults };
    }
  }

  save(value: T): void {
    try { localStorage.setItem(this.key, JSON.stringify(value)); } catch { /* storage full or blocked */ }
  }

  update(change: Partial<T>): T {
    const next = { ...this.load(), ...change };
    this.save(next);
    return next;
  }
}

export interface Settings { sound: boolean; music: boolean; vibration: boolean }
export const settingsStore = (gameId: string) =>
  new Store<Settings>(`${gameId}.settings`, { sound: true, music: true, vibration: true });

/** A short buzz on phones that allow it, if the player has vibration on. */
export function vibrate(settings: Settings, ms: number | number[]): void {
  if (settings.vibration && 'vibrate' in navigator) {
    try { navigator.vibrate(ms); } catch { /* not allowed */ }
  }
}
