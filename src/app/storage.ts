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
/** The save an import replaced, while it can still be brought back. */
export const undoTo = signal<Profile | null>(null);

const STORE = 'docs';
const LOCK = 'weftward-save';
/** The save as it was before importing. */
const BEFORE = 'before-import';
/** How many crossings the last imported save had. More than that means it has been played on. */
const MARK = 'import-mark';
const LEVELS = loadPhase().levels.length;
const NO_SAVE = 'This browser will not let us save, so progress lasts until you close the tab.';
/** Said wherever something would write over a save from a newer version, which nothing may. */
const NEWER_SAVE = 'Your own save is from a newer Weftward. Reload to update first.';
let importedAt = Number.POSITIVE_INFINITY;
/** The browser would not give us the lock, so we play without it and write nothing. */
let unlocked = false;
/** The next write clears every stored copy first. */
let wipe = false;
let db: IDBPDatabase | null = null;
let readOnly = false;
/** What 'profile' holds in the database, when it's known to be good. The next write backs it up. */
let lastStored: Profile | undefined;

const saver = makeSaver<Profile>(write, () => {
  storageNotice.value =
    'Your progress could not be saved just now. Use Export my save in Settings.';
});

async function write(doc: Profile): Promise<void> {
  if (!db || readOnly || unlocked || tabState.value !== 'ok') return;
  // Everything is asked for in one go, then committed. Reading the old copy first would leave a
  // gap in which a reload throws the whole save away.
  const tx = db.transaction(STORE, 'readwrite');
  const erase = wipe;
  const done: Promise<unknown>[] = [tx.done];
  if (erase) done.push(tx.store.clear());
  done.push(tx.store.put(doc, 'profile'));
  if (lastStored && !erase) done.push(tx.store.put(lastStored, 'backup'));
  tx.commit();
  await Promise.all(done);
  if (erase) wipe = false;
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
    const before = readSave(await db.get(STORE, BEFORE), LEVELS);
    undoTo.value = before.ok ? before.profile : null;
    const mark: unknown = await db.get(STORE, MARK);
    importedAt = typeof mark === 'number' ? mark : Number.POSITIVE_INFINITY;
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
    storageNotice.value = NO_SAVE;
    return profile.value ?? fresh();
  }
}

/** Takes the lock. Resolves false if another tab has it and `steal` is not set. */
function holdLock(steal: boolean): Promise<boolean> {
  unlocked = false;
  if (!navigator.locks) return Promise.resolve(true);
  return new Promise((resolve) => {
    let held = false;
    navigator.locks
      .request(LOCK, steal ? { steal: true } : { ifAvailable: true }, (lock) => {
        held = lock !== null;
        resolve(held);
        return lock ? new Promise<never>(() => {}) : undefined;
      })
      .catch((error: unknown) => {
        if (held && (error as Error).name === 'AbortError') {
          // Another tab took the lock from us.
          saver.drop();
          tabState.value = 'elsewhere';
          return;
        }
        // Blocked site data, say: no other tab is to blame, so play on.
        unlocked = true;
        resolve(true);
      });
  });
}

export async function openStore(): Promise<void> {
  const mine = await holdLock(false);
  tabState.value = mine ? 'ok' : 'elsewhere';
  profile.value = await read();
  if (unlocked) storageNotice.value = NO_SAVE;
  setSaver((p) => saver.save(p));
}

export async function takeOver(): Promise<void> {
  await holdLock(true);
  // Read again first: the other tab may have saved since we loaded.
  profile.value = await read();
  if (unlocked) storageNotice.value = NO_SAVE;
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
 * Swaps in another save. For an import, `old` is what is being replaced and `keep` says whether it
 * is the one to come back to. All of it is stored or none of it is, and the game only changes over
 * once it is. False if it could not be stored.
 */
async function replaceSave(
  next: Profile,
  imported?: { old: Profile | undefined; keep: boolean },
): Promise<boolean> {
  await saver.flush();
  const before = imported?.keep ? imported.old : undefined;
  if (db && !unlocked && tabState.value === 'ok') {
    try {
      const tx = db.transaction(STORE, 'readwrite');
      if (before) await tx.store.put(before, BEFORE);
      if (imported?.old) await tx.store.put(imported.old, 'backup');
      if (imported) await tx.store.put(next.game.crossings, MARK);
      await tx.store.put(next, 'profile');
      await tx.done;
      lastStored = next;
    } catch {
      return false;
    }
  }
  if (imported) importedAt = next.game.crossings;
  if (before) undoTo.value = before;
  profile.value = next;
  if (!unlocked) storageNotice.value = null;
  return true;
}

/** A crossing has been finished since the last import. */
const playedOn = (): boolean => (profile.value?.game.crossings ?? 0) > importedAt;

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
  if (readOnly) return NEWER_SAVE;
  const mine = profile.value;
  const old = mine && (mine.onboarded || mine.runs.length > 0) ? mine : undefined;
  // A second import leaves the first save set aside where it is, until a crossing is finished.
  const keep = !undoTo.value || playedOn();
  if (await replaceSave(result.profile, { old, keep })) return null;
  const failed = 'Your browser could not store that save, so nothing has changed.';
  storageNotice.value = failed;
  return failed;
}

async function backup(): Promise<Profile | null> {
  const result = readSave(await db?.get(STORE, 'backup'), LEVELS);
  return result.ok ? result.profile : null;
}

async function forgetReplaced(): Promise<void> {
  importedAt = Number.POSITIVE_INFINITY;
  undoTo.value = null;
  await db?.delete(STORE, BEFORE);
  await db?.delete(STORE, MARK);
}

/** The save to fall back on if this one breaks a screen: from before an import, else the last write. */
export async function goodCopy(): Promise<Profile | null> {
  return (playedOn() ? null : undoTo.value) ?? (await backup());
}

/** Goes back to an earlier copy, from `goodCopy` or an import. Returns a message if it could not. */
export async function restore(copy: Profile | null): Promise<string | null> {
  if (readOnly) return NEWER_SAVE;
  if (!copy) return 'The earlier save could not be read, so nothing has changed.';
  const forget = !playedOn();
  // The one being set aside is kept, in case it is wanted after all.
  if (profile.value && !unlocked) {
    await db?.put(STORE, profile.value, 'damaged').catch(() => {});
  }
  if (!(await replaceSave(copy))) return 'That could not be stored, so nothing has changed.';
  if (forget) await forgetReplaced();
  return null;
}

/** Puts back the save an import replaced. */
export async function undoImport(): Promise<string | null> {
  const failed = await restore(undoTo.value);
  if (!failed) await forgetReplaced();
  return failed;
}

/** Start over, and leave no copy of the old save behind. Returns a message if it may not. */
export function resetSave(): string | null {
  if (readOnly) return NEWER_SAVE;
  const next = newProfile(Date.now(), prefs());
  profile.value = next;
  importedAt = Number.POSITIVE_INFINITY;
  undoTo.value = null;
  wipe = true;
  saver.save(next);
  return null;
}

/** Ask the browser not to clear the save when space runs low. */
export function askToPersist(): void {
  navigator.storage?.persist?.().catch(() => {});
}
