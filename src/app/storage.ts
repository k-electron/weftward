/**
 * Keeps the profile in IndexedDB, with the previous good copy beside it. Only one tab writes:
 * it holds a lock, and another tab can take it over.
 */
import { signal } from '@preact/signals';
import { type IDBPDatabase, openDB } from 'idb';
import { loadPhase } from '../core/index.ts';
import { newProfile, type Prefs, readSave } from './document.ts';
import type { Profile } from './profile.ts';
import { makeSaver } from './saver.ts';
import { profile, setSaver } from './store.ts';

/** A message the player should see about their save, or null. */
export const storageNotice = signal<string | null>(null);
/** 'elsewhere': another tab holds the save, so this one must not write. */
export const tabState = signal<'ok' | 'elsewhere'>('ok');
/** An import has replaced a save that can still be brought back. */
export const canUndoImport = signal(false);

const STORE = 'docs';
const LOCK = 'weftward-save';
/** The save as it was before the last import. */
const BEFORE = 'before-import';
const LEVELS = loadPhase().levels.length;
/** The same save, held here too for when nothing can be stored. */
let replaced: Profile | undefined;
let db: IDBPDatabase | null = null;
let readOnly = false;
/** What 'profile' holds in the database, when it's known to be good. The next write backs it up. */
let lastStored: Profile | undefined;

const saver = makeSaver<Profile>(write, () => {
  storageNotice.value =
    'Your progress could not be saved just now. Use Export my save in Settings.';
});

async function write(doc: Profile): Promise<void> {
  if (!db || readOnly || tabState.value !== 'ok') return;
  // Everything is asked for in one go, then committed. Reading the old copy first would leave a
  // gap in which a reload throws the whole save away.
  const tx = db.transaction(STORE, 'readwrite');
  const puts = [tx.store.put(doc, 'profile')];
  if (lastStored) puts.push(tx.store.put(lastStored, 'backup'));
  tx.commit();
  await Promise.all([...puts, tx.done]);
  lastStored = doc;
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
  lastStored = undefined;
  try {
    db ??= await openDB(LOCK, 1, {
      upgrade: (d) => {
        d.createObjectStore(STORE);
      },
    });
    canUndoImport.value = (await db.getKey(STORE, BEFORE)) !== undefined;
    const main: unknown = await db.get(STORE, 'profile');
    const backup: unknown = await db.get(STORE, 'backup');
    if (main === undefined && backup === undefined) return fresh();

    const first = readSave(main, LEVELS);
    if (first.ok) {
      lastStored = first.profile;
      return first.profile;
    }
    if (first.reason === 'newer') {
      readOnly = true;
      storageNotice.value =
        'This save is from a newer Weftward. Reload to update. Nothing will be overwritten.';
      return fresh();
    }
    const second = readSave(backup, LEVELS);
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

/**
 * Swaps in another save, keeping `old` to come back to. All of it is stored or none of it is, and
 * the game only changes over once it is. False if it could not be stored.
 */
async function replaceSave(next: Profile, old?: Profile): Promise<boolean> {
  await saver.flush();
  if (db && tabState.value === 'ok') {
    try {
      const tx = db.transaction(STORE, 'readwrite');
      if (old) {
        await tx.store.put(old, BEFORE);
        await tx.store.put(old, 'backup');
      }
      await tx.store.put(next, 'profile');
      await tx.done;
      lastStored = next;
    } catch {
      return false;
    }
  }
  if (old) {
    replaced = old;
    canUndoImport.value = true;
  }
  profile.value = next;
  storageNotice.value = null;
  return true;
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
  const result = readSave(raw, LEVELS);
  if (!result.ok) {
    return result.reason === 'newer'
      ? 'That save is from a newer Weftward.'
      : 'That file is not a Weftward save.';
  }
  if (readOnly) return 'Your own save is from a newer Weftward. Reload to update first.';
  const mine = profile.value;
  const worthKeeping = mine && (mine.onboarded || mine.runs.length > 0) ? mine : undefined;
  if (await replaceSave(result.profile, worthKeeping)) return null;
  const failed = 'Your browser could not store that save, so nothing has changed.';
  storageNotice.value = failed;
  return failed;
}

async function stored(key: string): Promise<Profile | null> {
  const raw: unknown = db ? await db.get(STORE, key) : key === BEFORE ? replaced : undefined;
  const result = readSave(raw, LEVELS);
  return result.ok ? result.profile : null;
}

async function forgetReplaced(): Promise<void> {
  replaced = undefined;
  canUndoImport.value = false;
  await db?.delete(STORE, BEFORE);
}

/** The save to fall back on if this one breaks a screen: from before an import, else the last write. */
export async function goodCopy(): Promise<Profile | null> {
  return (await stored(BEFORE)) ?? (await stored('backup'));
}

/** Goes back to an earlier copy, from `goodCopy` or an import. Returns a message if it could not. */
export async function restore(copy: Profile | null): Promise<string | null> {
  if (!copy) return 'The earlier save could not be read, so nothing has changed.';
  // The one being set aside is kept, in case it is wanted after all.
  if (profile.value) await db?.put(STORE, profile.value, 'damaged').catch(() => {});
  if (!(await replaceSave(copy))) return 'That could not be stored, so nothing has changed.';
  await forgetReplaced();
  return null;
}

/** Puts back the save an import replaced. */
export const undoImport = async (): Promise<string | null> => restore(await stored(BEFORE));

/** Start over. The old save stays in the backup until the next write. */
export function resetSave(): void {
  const next = newProfile(Date.now(), prefs());
  profile.value = next;
  saver.save(next);
  forgetReplaced().catch(() => {});
}

/** Ask the browser not to clear the save when space runs low. */
export function askToPersist(): void {
  navigator.storage?.persist?.().catch(() => {});
}
