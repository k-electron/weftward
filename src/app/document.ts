/** The saved document: making a fresh one, and reading one that may be old, newer or damaged. */
import { newRecord } from '../core/learner/record.ts';
import { newGameSave } from '../game/shop.ts';
import { PROFILE_VERSION, type Profile, type Settings } from './profile.ts';

export interface Prefs {
  reduceMotion: boolean;
  highContrast: boolean;
}

function defaultSettings(prefs: Prefs): Settings {
  return {
    master: 0.8,
    music: 0.5,
    sfx: 0.8,
    shake: prefs.reduceMotion ? 0 : 0.6,
    reduceMotion: prefs.reduceMotion,
    reduceFlash: prefs.reduceMotion,
    textSize: 1,
    highContrast: prefs.highContrast,
    quality: 'auto',
  };
}

export function newProfile(now: number, prefs: Prefs): Profile {
  return {
    version: PROFILE_VERSION,
    createdAt: now,
    name: '',
    onboarded: false,
    learner: newRecord(),
    game: newGameSave(),
    settings: defaultSettings(prefs),
    runs: [],
  };
}

export type ReadResult =
  | { ok: true; profile: Profile }
  /** 'newer' was written by a later version of the game and must be left alone. */
  | { ok: false; reason: 'newer' | 'broken' };

/** One step per version: `MIGRATIONS[n]` turns a version n document into version n+1. */
const MIGRATIONS: Record<number, (doc: Obj) => Obj> = {};

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** Stored values over the defaults, keeping only those of the right type. */
function fill<T extends object>(defaults: T, stored: unknown): T {
  const out = { ...defaults } as Obj;
  if (isObj(stored)) {
    for (const [k, v] of Object.entries(stored)) {
      const d = out[k];
      if (d === undefined || d === null) out[k] = v;
      else if (Array.isArray(d)) out[k] = Array.isArray(v) ? v : d;
      else if (typeof d === 'object') out[k] = isObj(v) ? v : d;
      else if (typeof v === typeof d) out[k] = v;
    }
  }
  return out as T;
}

export function readSave(raw: unknown): ReadResult {
  const broken = { ok: false, reason: 'broken' } as const;
  if (!isObj(raw) || !Number.isInteger(raw.version) || (raw.version as number) < 1) return broken;
  let version = raw.version as number;
  if (version > PROFILE_VERSION) return { ok: false, reason: 'newer' };
  let doc = raw;
  while (version < PROFILE_VERSION) {
    const step = MIGRATIONS[version];
    if (!step) return broken;
    doc = step(doc);
    version++;
  }

  const { learner, game, runs } = doc;
  if (!isObj(learner) || !isObj(learner.keys) || !isObj(game) || !Array.isArray(runs))
    return broken;
  if (!isNum(learner.level) || learner.level < 1 || learner.level > 10) return broken;
  const keysOk = Object.values(learner.keys).every(
    (k) => isObj(k) && Array.isArray(k.last) && Array.isArray(k.times) && Array.isArray(k.wrong),
  );
  if (!keysOk || !isNum(game.dust)) return broken;

  const fresh = newProfile(isNum(doc.createdAt) ? doc.createdAt : 0, {
    reduceMotion: false,
    highContrast: false,
  });
  const gameSave = fill(fresh.game, game);
  return {
    ok: true,
    profile: {
      version: PROFILE_VERSION,
      createdAt: fresh.createdAt,
      name: typeof doc.name === 'string' ? doc.name.slice(0, 40) : '',
      onboarded: doc.onboarded === true,
      learner: fill(fresh.learner, learner),
      game: { ...gameSave, worn: fill(fresh.game.worn, gameSave.worn) },
      settings: fill(fresh.settings, doc.settings),
      runs: runs.filter(
        (r) => isObj(r) && isNum(r.at) && isObj(r.keys),
      ) as unknown as Profile['runs'],
    },
  };
}
