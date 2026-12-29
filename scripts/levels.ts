/**
 * For whoever edits the level file.
 *   pnpm levels:check                         find mistakes before anyone types
 *   pnpm levels:preview <level> [learner]     print one run of a level, and why each line
 *   pnpm levels:simulate [learners-per-kind]  made-up learners through the whole phase
 */
import { readFileSync } from 'node:fs';
import { checkText } from '../src/core/config/check.ts';
import { parsePhase } from '../src/core/config/parse.ts';
import type { Phase } from '../src/core/config/types.ts';
import { starGate } from '../src/core/engine/stars.ts';
import { newRecord } from '../src/core/learner/record.ts';
import { createTypist, KINDS, type KindName } from '../src/core/sim/learner.ts';
import { type Journey, playPhase, playRun } from '../src/core/sim/play.ts';

const FILE = new URL('../src/core/config/phase1.yaml', import.meta.url);
const DAY = 86_400_000;
const MAX_RUNS = 30;

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

function preview(phase: Phase, level: number, name: string): void {
  if (!phase.levels[level - 1]) fail(`There is no level ${level}.`);
  if (!(name in KINDS)) fail(`Learners: ${Object.keys(KINDS).join(', ')}`);
  const typist = createTypist(KINDS[name as KindName], 1);
  let record = newRecord();
  let now = Date.UTC(2027, 0, 1);
  // Play up to the level, so the record looks like this learner's.
  for (let run = 0; record.level < level && run < MAX_RUNS; run++) {
    now += DAY;
    record = playRun(phase, record, typist, now, run).record;
  }
  const replay = record.level !== level || starGate(phase, record) ? level : undefined;
  const { summary, whys } = playRun(phase, record, typist, now + DAY, 99, replay);
  console.log(`Level ${level}: ${phase.levels[level - 1]?.name} (${KINDS[name as KindName].name})`);
  for (const [i, text] of summary.texts.entries()) {
    const share = Math.round((summary.lines[i]?.clean ?? 0) * 100);
    console.log(`\n${String(i + 1).padStart(2)}  ${text}   [${share}% right]`);
    console.log(`    ${whys[i]?.slice(1).join('. ') ?? ''}`);
  }
  console.log(`\n${summary.outcome}, ${Math.round(summary.clean * 100)}% right`);
  for (const r of summary.requirements) console.log(`  ${r.met ? 'yes' : 'not yet'}  ${r.label}`);
}

const median = (values: number[]) => values.sort((a, b) => a - b)[values.length >> 1];

function simulate(phase: Phase, learners: number): void {
  console.log(
    '| Made-up learner | Finished within 30 runs | Usual runs | Usual presses | Gate runs |',
  );
  console.log('| --- | --- | --- | --- | --- |');
  for (const kind of Object.values(KINDS)) {
    const journeys: Journey[] = Array.from({ length: learners }, (_, i) =>
      playPhase(phase, kind, i + 1, MAX_RUNS),
    );
    const done = journeys.filter((j) => j.done);
    const gate = journeys.reduce((sum, j) => sum + j.gateRuns, 0) / learners;
    console.log(
      `| ${kind.name} | ${done.length} of ${learners} | ${median(done.map((j) => j.runs)) ?? ''} | ${
        median(done.map((j) => j.presses)) ?? ''
      } | ${gate.toFixed(1)} |`,
    );
  }
}

const [command, ...args] = process.argv.slice(2);
const text = readFileSync(FILE, 'utf8');

if (command === 'check') {
  const problems = checkText(text);
  if (problems.length > 0) fail(problems.join('\n'));
  console.log(`The level file is fine: ${parsePhase(text).levels.length} levels.`);
} else if (command === 'preview') {
  preview(parsePhase(text), Number(args[0] ?? 1), args[1] ?? 'steady');
} else if (command === 'simulate') {
  simulate(parsePhase(text), Number(args[0] ?? 12));
} else {
  fail('Use: levels check, levels preview <level> [learner], or levels simulate [n]');
}
