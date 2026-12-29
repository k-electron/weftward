/**
 * One crossing, wired up: the run (teaching), the crossing (game), canvas, sound and the profile.
 * The screen clock for help lives here, and so does the keyboard.
 */
import { type Signal, signal } from '@preact/signals';
import { pickTip } from '../content/advisor.ts';
import { nextPage } from '../content/pages.ts';
import { type TutorialTrigger, tutorialSteps } from '../content/tutorial.ts';
import { loadPhase, metKeys, starGate, startRun, weakKeys } from '../core/index.ts';
import { keyFromCode } from '../core/layout.ts';
import type { HelpCue, HelpDirective, Key, LinePlan, LineScore } from '../core/types.ts';
import { createCrossing } from '../game/crossing.ts';
import { bankCrossing } from '../game/shop.ts';
import type { CharmId, GameEvent } from '../game/types.ts';
import { guardNav, setNavEnabled } from '../ui/nav.ts';
import { clock } from './clock.ts';
import type { Profile } from './profile.ts';
import { toRunLog } from './runlog.ts';
import { askToPersist } from './storage.ts';
import { audio, go, lastResult, profile, stage, updateProfile } from './store.ts';
import type { CrossingView, Phase } from './view.ts';

/** The pull gets this long before the next line starts. A press skips it. */
const BEAT_MS = 900;
/** After the last line: time to watch the sky close. */
const END_MS = 2200;
/** The longest pause that counts as time. Anything longer is the learner being away. */
const LONGEST_GAP_MS = 10_000;
const TYPABLE =
  /^(Key[A-Z]|Digit\d|Space|Semicolon|Quote|Slash|Comma|Period|Bracket(Left|Right)|Backslash|IntlBackslash|Minus|Equal|Backquote|CapsLock|Backspace)$/;

export interface Session {
  readonly view: Signal<CrossingView>;
  readonly seed: number;
  /** Share of the sky already woven when this crossing began. */
  readonly mended: number;
  take(id: CharmId): void;
  reroll(): void;
  pause(): void;
  resume(): void;
  /** Ends early. The practice is kept and nothing moves on. */
  leave(): void;
  destroy(): void;
}

/** The crossing under way, if any. It outlives the screen so the almanac can be opened from pause. */
export const session = signal<Session | null>(null);

const phase = loadPhase();

const HAND_MOVED = 'Your hand may have moved. Feel for the bumps on F and J.';

const keyName = (key: Key): string => (key === ' ' ? 'space' : key.toUpperCase());

export function startSession(practiceLevel?: number): Session {
  const first = profile.value;
  if (!first) throw new Error('No profile loaded');
  const opening: Profile = first;
  const seed = (Math.random() * 0x7fffffff) | 0;
  const run = startRun(phase, {
    record: first.learner,
    now: clock.now(),
    seed,
    ...(practiceLevel === undefined ? {} : { practiceLevel }),
  });
  const firstEver = first.game.crossings === 0;
  const crossing = createCrossing({
    level: run.level,
    seed,
    charmsKnown: first.game.charmsKnown,
    town: first.game.town,
    keysInPlay: metKeys(phase, run.level),
    weakestKey: weakKeys(first.learner)[0] ?? null,
  });

  // The engine sends the learner back to an older isle while a star gate is shut.
  const gate =
    practiceLevel === undefined && run.mode === 'practice' ? starGate(phase, first.learner) : null;

  let plan: LinePlan | null = run.nextLine();
  /** The next line has been shown but not yet started. */
  let waiting = true;
  let requirementsBefore = run.requirements();
  let resumeTo: Phase = 'ready';
  let shift = 0;
  let lastT: number | null = null;
  let pausedAt = 0;
  let pulls = 0;
  let idle: ReturnType<typeof setTimeout> | undefined;
  let beat: ReturnType<typeof setTimeout> | undefined;
  let help: HelpDirective = { now: [], ifIdle: null };
  let said = '';
  const fired = new Map<CharmId, number>();
  let ended = false;
  /** Dust already in the save. It goes in line by line, so closing the tab loses none of it. */
  let banked = 0;

  const view = signal<CrossingView>({
    phase: 'ready',
    level: run.level,
    mode: run.mode,
    gate,
    text: plan?.text ?? '',
    parts: plan?.parts ?? [],
    show: plan?.display.show ?? 'line',
    cursor: 0,
    missed: new Set(),
    wrongs: 0,
    help: [],
    message: null,
    thread: 0,
    tension: 1,
    weave: 0,
    dust: 0,
    pull: null,
    woven: 0,
    charms: [],
    knots: requirementsBefore,
    loosened: new Set(),
    cards: null,
    rerolls: crossing.rerolls,
    homed: { f: false, j: false },
    tip: null,
    bark: null,
    announce: '',
  });

  const set = (change: Partial<CrossingView>) => {
    view.value = { ...view.value, ...change };
  };

  function emit(events: readonly GameEvent[], missSound = true): void {
    stage.value?.handle(events);
    audio.value?.handle(events, { missSound });
  }

  // ---------------------------------------------------------------- words around the line

  /** Shows a tutorial card for this moment, once ever. */
  function teach(trigger: TutorialTrigger): boolean {
    const step = tutorialSteps(trigger, profile.value?.game.tips ?? [])[0];
    if (!step) return false;
    seen(step.id);
    set({ tip: { title: step.title, text: step.text } });
    return true;
  }

  function seen(id: string): void {
    updateProfile((p) => ({ ...p, game: { ...p.game, tips: [...p.game.tips, id] } }));
  }

  function bark(trigger: 'before' | 'line' | 'return', line?: LineScore): void {
    const p = profile.value;
    if (!p) return;
    const tip = pickTip({
      trigger,
      record: run.record(),
      game: p.game,
      ...(line ? { line } : {}),
      now: clock.now(),
      seed: seed + view.value.woven,
    });
    if (tip) seen(tip.id);
    set({ bark: tip?.text ?? null });
  }

  /** The card for something this level does for the first time, read off its settings. */
  function levelCard(): TutorialTrigger | null {
    const level = phase.levels[run.level - 1];
    if (!level) return null;
    if (level.opens === 'new session') return 'check';
    if (level.pass.pace !== undefined) return 'pace';
    return level.settings.sound ? null : 'quiet-misses';
  }

  /** Before the first line: the one card this moment calls for, or else a word from Bobbin. */
  function greet(): void {
    const { learner } = opening;
    const own = levelCard();
    // The first cold start comes first: that is the moment its card explains.
    const taught =
      (plan?.cold && teach('second-sitting')) ||
      (gate && teach('first-gate')) ||
      (own !== null && teach(own)) ||
      (learner.sitting >= 2 && teach('second-sitting'));
    if (taught || firstEver) return;
    const away = learner.lastPressAt > 0 && clock.now() - learner.lastPressAt > 86_400_000;
    bark(away ? 'return' : 'before');
  }

  // ---------------------------------------------------------------- help

  function showHelp(directive: HelpDirective): void {
    help = directive;
    set({ help: directive.now });
    armHelp();
  }

  function armHelp(): void {
    clearTimeout(idle);
    const wait = help.ifIdle;
    if (!wait || view.value.phase !== 'typing' || waiting) return;
    idle = setTimeout(() => {
      const now: HelpCue[] = [...help.now.filter((c) => c.key !== wait.cue.key), wait.cue];
      help = { now, ifIdle: null };
      set({ help: now });
    }, wait.afterMs);
  }

  // ---------------------------------------------------------------- the flow of lines

  /** The level's soft beat, if it has one and the player wants it. */
  function soundBeat(): void {
    const wanted = profile.value?.settings.softBeat !== false;
    audio.value?.beat(wanted ? (plan?.display.beat ?? null) : null);
  }

  /** Starts the line that is on screen. */
  function activate(): void {
    if (!plan) return;
    clearTimeout(beat);
    waiting = false;
    requirementsBefore = run.requirements();
    emit(crossing.lineStart(plan.parts, plan.text));
    soundBeat();
    const { say } = plan.display;
    const fresh = say !== said;
    said = say;
    set({
      message: fresh && say ? say : null,
      thread: crossing.loom.thread,
      tension: crossing.loom.tension,
      loosened: new Set(),
    });
    showHelp(plan.help);
    if (firstEver && plan.index >= 1 && plan.index <= 3) {
      teach(`crossing1-line${plan.index + 1}` as TutorialTrigger);
    }
  }

  /** Puts the next line on screen, still waiting. */
  function lay(): void {
    set({
      text: plan?.text ?? '',
      parts: plan?.parts ?? [],
      show: plan?.display.show ?? 'line',
      cursor: 0,
      missed: new Set(),
      wrongs: 0,
      help: [],
      tip: null,
    });
    waiting = true;
    clearTimeout(idle);
  }

  function offerDraft(): boolean {
    // The first crossing is for the typing and the pull. Charms arrive with the second.
    if (firstEver) return false;
    const cards = crossing.draft();
    if (!cards) return false;
    setNavEnabled(true);
    guardNav(600);
    clearTimeout(idle);
    set({ phase: 'draft', cards, rerolls: crossing.rerolls });
    teach('before-crossing2');
    return true;
  }

  function afterBeat(): void {
    if (view.value.phase !== 'typing' || !waiting) return;
    if (!offerDraft()) activate();
  }

  function finishLine(score: LineScore): void {
    const after = run.requirements();
    const events = crossing.lineEnd(score, requirementsBefore, after);
    emit(events, plan?.display.sound ?? true);
    const pulled = events.find((e) => e.type === 'pull');
    const knots = events.flatMap((e) => (e.type === 'knot' ? [e.requirement] : []));
    const leaving = events.some((e) => e.type === 'guardianLeaves');
    const woven = view.value.woven + 1;
    clearTimeout(idle);
    audio.value?.beat(null);
    const earned = crossing.dust - banked;
    banked = crossing.dust;
    updateProfile((p) => ({
      ...p,
      learner: run.record(),
      game: {
        ...p.game,
        dust: p.game.dust + earned,
        dustEver: p.game.dustEver + earned,
      },
    }));

    if (pulled) {
      const { thread, tension, times, weave } = pulled;
      pulls += 1;
      set({
        pull: {
          thread,
          tension,
          times,
          weave,
          id: pulls,
          tier: weave >= 150 ? 3 : weave >= 60 ? 2 : 1,
        },
        announce: [
          `Line done. ${thread} thread times ${tension} tension is ${weave} weave.`,
          ...knots.map((k) => `Knot untied: ${k.label}.`),
          leaving ? 'The guardian moth leaves.' : '',
        ].join(' '),
      });
    }
    set({
      woven,
      weave: crossing.loom.weave,
      dust: crossing.dust,
      knots: after,
      loosened: new Set(knots.map((k) => k.id)),
      help: [],
      message: null,
      tip: null,
    });
    help = { now: [], ifIdle: null };
    bark('line', score);

    plan = run.nextLine();
    if (!plan) {
      set({ phase: 'ending' });
      // Banked now, so a reload while the sky closes loses nothing. Only the move on waits.
      bank();
      askToPersist();
      beat = setTimeout(finish, END_MS);
      return;
    }
    // Leave the finished line up for a moment so the last letter is seen to land.
    waiting = true;
    beat = setTimeout(() => {
      lay();
      afterBeat();
    }, BEAT_MS);
  }

  function press(code: string, timeStamp: number): void {
    if (!plan) return;
    const { cursor, text, missed, wrongs } = view.value;
    let t = timeStamp - shift;
    if (lastT !== null && t - lastT > LONGEST_GAP_MS) {
      shift += t - lastT - LONGEST_GAP_MS;
      t = lastT + LONGEST_GAP_MS;
    }
    lastT = t;

    const expected = text[cursor] as Key;
    const key = keyFromCode(code);
    const reply = run.press({ key, t, helped: help.now.some((c) => c.key === expected) });
    const events = crossing.press(reply, expected, key);
    emit(events, reply.sound);

    let marks = missed;
    const mark = (i: number) => {
      marks = new Set(marks).add(i);
    };
    // A moved hand is not a miss: no red, on the letter or as a flash.
    if (reply.live === 'wrong' && !reply.handMoved) mark(cursor);
    if (reply.steppedBackTo !== null) mark(reply.steppedBackTo);

    let message = reply.live === 'right' ? null : view.value.message;
    // Before the screen takes them back, the miss is all they are told.
    if (reply.steppedBackTo !== null) {
      message = `Back to the ${keyName(text[reply.cursor] as Key)}.`;
    }
    if (reply.handMoved) message = HAND_MOVED;

    for (const event of events) {
      if (event.type === 'charm') fired.set(event.id, (fired.get(event.id) ?? 0) + 1);
    }

    set({
      cursor: reply.cursor,
      missed: marks,
      wrongs: reply.live === 'right' ? 0 : reply.handMoved ? wrongs : wrongs + 1,
      message,
      thread: crossing.loom.thread,
      tension: crossing.loom.tension,
      dust: crossing.dust,
      charms: view.value.charms.map((c) => ({ ...c, fired: fired.get(c.id) ?? 0 })),
      pull: null,
      bark: null,
      announce: reply.handMoved ? HAND_MOVED : view.value.announce,
    });

    if (reply.lineDone && reply.score) finishLine(reply.score);
    else showHelp(reply.help);
  }

  /** Backspace, Caps Lock, digits and the like are not tries at a letter, so nothing is missed. */
  function stray(key: string): void {
    if (waiting || !plan) return;
    if (key === 'Backspace' && !profile.value?.game.tips.includes('no-backspace')) {
      seen('no-backspace');
      set({ message: 'There is no backspace here. Just press the letter that is waiting.' });
    }
    // Caps Lock is beside A, so it hints that the hand has drifted.
    if (key !== 'CapsLock') return;
    const reply = run.press({ key, t: performance.now() - shift, helped: false });
    if (!reply.handMoved) return;
    crossing.handMoved(reply.cursor);
    emit([{ type: 'handMoved' }]);
    set({ message: HAND_MOVED, announce: HAND_MOVED });
  }

  // ---------------------------------------------------------------- ending

  function bank(): ReturnType<typeof run.finish>['summary'] {
    const { record, summary } = run.finish();
    const passed = summary.outcome === 'passed' || summary.outcome === 'phase done';
    const result = crossing.finish(passed);
    const p = profile.value;
    if (!p) return summary;
    const complete = plan === null;
    const log = toRunLog(summary, {
      at: clock.now(),
      sitting: record.sitting,
      weave: result.weave,
      dust: result.dust,
    });
    const page = complete ? nextPage(p.game.pages, record.phaseDone) : null;
    const owed = result.dust - banked;
    banked = result.dust;
    updateProfile((now) => {
      const game = complete
        ? bankCrossing(now.game, { ...result, dust: owed })
        : {
            ...now.game,
            dust: now.game.dust + owed,
            dustEver: now.game.dustEver + owed,
            felled: now.game.felled + result.felled,
          };
      return {
        ...now,
        learner: record,
        game: page ? { ...game, pages: [...game.pages, page.id] } : game,
        runs: summary.lines.length ? [...now.runs, log] : now.runs,
      };
    });
    if (complete) {
      lastResult.value = {
        summary,
        ...result,
        newRecord: p.game.bestLine > 0 && result.bestLine > p.game.bestLine,
        page: page?.id ?? null,
      };
    }
    return summary;
  }

  function finish(): void {
    if (ended) return;
    destroy();
    guardNav(800);
    go({ name: 'results' });
  }

  function leave(): void {
    if (ended) return;
    bank();
    destroy();
    go({ name: 'homerow' });
  }

  // ---------------------------------------------------------------- pause and keys

  function pause(): void {
    const now = view.value.phase;
    if (now === 'paused' || now === 'ending') return;
    resumeTo = now;
    pausedAt = performance.now();
    clearTimeout(idle);
    clearTimeout(beat);
    audio.value?.beat(null);
    setNavEnabled(true);
    guardNav(250);
    set({ phase: 'paused' });
  }

  function resume(): void {
    if (view.value.phase !== 'paused') return;
    shift += performance.now() - pausedAt;
    set({ phase: resumeTo });
    setNavEnabled(resumeTo === 'draft');
    if (resumeTo !== 'typing') return;
    if (waiting) {
      lay();
      afterBeat();
    } else {
      soundBeat();
      armHelp();
    }
  }

  function onKey(e: KeyboardEvent): void {
    // Menus take their keys first and mark them used.
    if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
    const now = view.value.phase;
    if (now === 'paused') return;
    if (e.code === 'Escape') {
      e.preventDefault();
      if (!e.repeat) pause();
      return;
    }
    if (!TYPABLE.test(e.code)) return;
    e.preventDefault();
    if (e.repeat || now === 'draft' || now === 'ending') return;

    // The core dates sittings by the wall clock. After a long break it deals a cold line instead.
    const cold = run.wake(clock.now());
    if (cold) {
      plan = cold;
      lay();
      teach('second-sitting');
      // The key that brought them back hasn't seen this line, so it isn't judged.
      if (now === 'typing') {
        activate();
        return;
      }
    }

    if (now === 'ready') {
      const { f, j } = view.value.homed;
      const homed = { f: f || e.code === 'KeyF', j: j || e.code === 'KeyJ' };
      set({ homed });
      if (homed.f && homed.j) {
        set({ phase: 'typing', bark: null, tip: null });
        activate();
      }
      return;
    }

    if (keyFromCode(e.code).length !== 1) {
      stray(keyFromCode(e.code));
      return;
    }
    if (waiting) {
      // A space typed out of habit after the last word is not a mistake.
      if (e.code === 'Space') return;
      // Pressing on skips the rest of the pull. That key hasn't seen the next line yet.
      clearTimeout(beat);
      lay();
      afterBeat();
      return;
    }
    press(e.code, e.timeStamp);
  }

  function onVisibility(): void {
    if (document.hidden) pause();
  }

  function destroy(): void {
    ended = true;
    clearTimeout(idle);
    clearTimeout(beat);
    window.removeEventListener('keydown', onKey);
    document.removeEventListener('visibilitychange', onVisibility);
    audio.value?.beat(null);
    stage.value?.setAnchors(() => null);
    setNavEnabled(true);
    if (session.value === self) session.value = null;
  }

  const self: Session = {
    view,
    seed,
    mended: first.learner.passed.length / phase.levels.length,
    take(id) {
      crossing.take(id);
      const card = view.value.cards?.find((c) => c.id === id);
      if (!card || !crossing.loom.charms.includes(id)) return;
      audio.value?.ui('choose');
      set({ charms: [...view.value.charms, { ...card, fired: 0 }], cards: null, tip: null });
      setNavEnabled(false);
      if (view.value.woven === 0) {
        set({ phase: 'ready' });
        greet();
      } else {
        set({ phase: 'typing' });
        activate();
      }
    },
    reroll() {
      const cards = crossing.reroll();
      if (cards) set({ cards, rerolls: crossing.rerolls });
    },
    pause,
    resume,
    leave,
    destroy,
  };

  window.addEventListener('keydown', onKey);
  document.addEventListener('visibilitychange', onVisibility);
  audio.value?.music('crossing');
  setNavEnabled(false);

  if (!offerDraft()) greet();

  session.value = self;
  return self;
}
