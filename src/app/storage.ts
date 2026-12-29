/**
 * Keeps the profile in IndexedDB, with the previous good copy beside it. Only one tab writes:
 * it holds a lock, and another tab can take it over.
 */
import { signal } from '@preact/signals';
import { type IDBPDatabase, openDB } from 'idb';
import { newProfile, type Prefs, readSave } from './document.ts';
import type { Profile } from './profile.ts';
import { makeSaver } from './saver.ts';
import { profile, setSaver } from './store.ts';

/** A message the player should see about their save, or null. */
export const storageNotice = signal<string | null>(null);
/** 'elsewhere': another tab holds the save, so this one must not write. */
export const tabState = signal<'ok' | 'elsewhere'>('ok');

const STORE = 'docs';
const LOCK = 'weftward-save';
let db: IDBPDatabase | null = null;
let readOnly = false;

const saver = makeSaver<Profile>(write, () => {
  storageNotice.value = 'Your progress could not be saved just now. Export it in Settings.';
});

async function write(doc: Profile): Promise<void> {
  if (!db || readOnly || tabState.value !== 'ok') return;
  const tx = db.transaction(STORE, 'readwrite');
  const previous = await tx.store.get('profile');
  if (previous !== undefined && readSave(previous).ok) await tx.store.put(previous, 'backup');
  await tx.store.put(doc, 'profile');
  await tx.done;
}

function prefs(): Prefs {
  return {
    reduceMotion: matchMedia('(prefers-reduced-motion: reduce)').matches,
    highContrast: matchMedia('(prefers-contrast: more)').matches,
  };
}

async function read(): Promise<Profile> {
  const fresh = () => newProfile(Date.now(), prefs());
  readOnly = false;
  try {
    db ??= await openDB(LOCK, 1, {
      upgrade: (d) => {
        d.createObjectStore(STORE);
      },
    });
    const main: unknown = await db.get(STORE, 'profile');
    const backup: unknown = await db.get(STORE, 'backup');
    if (main === undefined && backup === undefined) return fresh();

    const first = readSave(main);
    if (first.ok) return first.profile;
    if (first.reason === 'newer') {
      readOnly = true;
      storageNotice.value =
        'This save is from a newer Weftward. Reload to update. Nothing will be overwritten.';
      return fresh();
    }
    const second = readSave(backup);
    if (second.ok) {
      storageNotice.value = 'Your last save was damaged, so we used the one before it.';
      return second.profile;
    }
    await db.put(STORE, main ?? backup, 'damaged');
    storageNotice.value = 'We could not read your save. A copy of it has been kept.';
    return fresh();
  } catch {
    db = null;
    storageNotice.value =
      'This browser will not let us save, so progress lasts until you close the tab.';
    return profile.value ?? fresh();
  }
}

/** Takes the lock. Resolves false if another tab has it and `steal` is not set. */
function holdLock(steal: boolean): Promise<boolean> {
  if (!navigator.locks) return Promise.resolve(true);
  return new Promise((resolve) => {
    navigator.locks
      .request(LOCK, steal ? { steal: true } : { ifAvailable: true }, (lock) => {
        resolve(lock !== null);
        return lock ? new Promise<never>(() => {}) : undefined;
      })
      .catch(() => {
        // Another tab took the lock from us.
        saver.drop();
        tabState.value = 'elsewhere';
      });
  });
}

export async function openStore(): Promise<void> {
  const mine = await holdLock(false);
  tabState.value = mine ? 'ok' : 'elsewhere';
  profile.value = await read();
  setSaver((p) => saver.save(p));
}

export async function takeOver(): Promise<void> {
  await holdLock(true);
  // Read again first: the other tab may have saved since we loaded.
  profile.value = await read();
  tabState.value = 'ok';
}

export function exportSave(): void {
  const p = profile.value;
  if (!p) return;
  const url = URL.createObjectURL(new Blob([JSON.stringify(p)], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `weftward-save-${new Date().toISOString().slice(0, 10)}.json`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Replaces the profile with the one in the file. Returns a message if it could not. */
export async function importSave(file: File): Promise<string | null> {
  if (file.size > 20_000_000) return 'That file is too big to be a Weftward save.';
  let raw: unknown;
  try {
    raw = JSON.parse(await file.text());
  } catch {
    return 'That file is not a Weftward save.';
  }
  const result = readSave(raw);
  if (!result.ok) {
    return result.reason === 'newer'
      ? 'That save is from a newer Weftward.'
      : 'That file is not a Weftward save.';
  }
  readOnly = false;
  profile.value = result.profile;
  saver.save(result.profile);
  await saver.flush();
  storageNotice.value = null;
  return null;
}

/** Start over. The old save stays in the backup until the next write. */
export function resetSave(): void {
  const next = newProfile(Date.now(), prefs());
  profile.value = next;
  saver.save(next);
}

/** Ask the browser not to clear the save when space runs low. */
export function askToPersist(): void {
  navigator.storage?.persist?.().catch(() => {});
}
