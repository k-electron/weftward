/** Saves for later states, made by playing the real core with a made-up learner. */
import { readFileSync } from 'node:fs';
import type { Page } from '@playwright/test';
import { newProfile } from '../../src/app/document.ts';
import type { Profile } from '../../src/app/profile.ts';
import { toRunLog } from '../../src/app/runlog.ts';
import { TUTORIAL } from '../../src/content/tutorial.ts';
import { parsePhase } from '../../src/core/config/parse.ts';
import { newRecord } from '../../src/core/learner/record.ts';
import { createTypist, KINDS } from '../../src/core/sim/learner.ts';
import { playRun, RUNS_A_SITTING } from '../../src/core/sim/play.ts';
import type { LearnerRecord } from '../../src/core/types.ts';

export const PHASE = parsePhase(
  readFileSync(new URL('../../src/core/config/phase1.yaml', import.meta.url), 'utf8'),
);

const DAY = 86_400_000;
const MINUTE = 60_000;

/**
 * Plays run after run until `reached` says so. The last one ends a minute ago, so the save is in the
 * middle of a sitting.
 */
export function playedSave(
  reached: (record: LearnerRecord, runs: number) => boolean,
  dust = 0,
): Profile {
  const typist = createTypist(KINDS.quick, 1);
  const profile = newProfile(Date.now() - 90 * DAY, { reduceMotion: false, highContrast: false });
  let record = newRecord();
  let now = profile.createdAt;
  while (!reached(record, profile.runs.length)) {
    if (profile.runs.length >= 60) throw new Error('The made-up learner never got there');
    now += profile.runs.length % RUNS_A_SITTING === 0 ? DAY : 6 * MINUTE;
    const played = playRun(PHASE, record, typist, now, profile.runs.length);
    record = played.record;
    profile.runs.push(
      toRunLog(played.summary, { at: now, sitting: record.sitting, weave: 400, dust: 40 }),
    );
  }
  profile.onboarded = true;
  profile.learner = { ...record, lastPressAt: Date.now() - MINUTE };
  profile.game = {
    ...profile.game,
    dust,
    dustEver: dust + profile.runs.length * 40,
    crossings: profile.runs.length,
    tips: TUTORIAL.map((step) => step.id),
  };
  return profile;
}

/** Puts a save in the browser before the game loads there. */
export async function plant(page: Page, url: string, profile: Profile): Promise<void> {
  // A file on the same origin that runs none of the game, so nothing writes over the save.
  await page.goto(`${url.replace(/\/$/, '')}/icon.svg`);
  await page.evaluate(
    (doc) =>
      new Promise<void>((resolve, reject) => {
        const request = indexedDB.open('weftward-save', 1);
        request.onupgradeneeded = () => request.result.createObjectStore('docs');
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
          const db = request.result;
          const tx = db.transaction('docs', 'readwrite');
          tx.objectStore('docs').put(doc, 'profile');
          tx.onerror = () => reject(tx.error);
          tx.oncomplete = () => {
            db.close();
            resolve();
          };
        };
      }),
    profile,
  );
}
