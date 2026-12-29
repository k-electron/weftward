/**
 * One crossing, wired up: the run (teaching), the crossing (game), canvas, sound and the profile.
 * The screen clock for help lives here, and so does the keyboard.
 */
import { type Signal, signal } from '@preact/signals';
import { RECKON_MS, SUM_LEAD, SUM_STEP, slamAt } from '../audio/api.ts';
import { pickTip } from '../content/advisor.ts';
import { isleIntro } from '../content/intro.ts';
import { homeIsles } from '../content/isles.ts';
import { LAST_PAGE, turnsUp } from '../content/pages.ts';
import { shows } from '../content/shows.ts';
import { explained, type TutorialTrigger, tutorialSteps } from '../content/tutorial.ts';
import { sittingAt } from '../core/engine/rest.ts';
import { confusedPairs, loadPhase, metKeys, starGate, startRun, weakKeys } from '../core/index.ts';
import { keyFromCode, keyName } from '../core/layout.ts';
import type {
  HelpCue,
  HelpDirective,
  Key,
  LearnerRecord,
  LinePlan,
  LineScore,
  Requirement,
  RunSummary,
} from '../core/types.ts';
import { charmById } from '../game/charms.ts';
import { createCrossing } from '../game/crossing.ts';
import { barFor } from '../game/pull.ts';
import { bankCrossing, latestFor, voyageIn } from '../game/shop.ts';
import type { Charm, CharmId, GameEvent, GameSave } from '../game/types.ts';
import { LEAVE_MS, LEAVE_MS_REDUCED } from '../render/api.ts';
import { guardNav, holdNav, releaseNav, setNavEnabled } from '../ui/nav.ts';
import { createQuietGate, QUIET_GAP_MS } from '../ui/quiet.ts';
import { clock } from './clock.ts';
import { CHARM_COLOURS } from './pays.ts';
import type { Profile } from './profile.ts';
import { type Reckoning, reckon, reckonNote, type WovenLine } from './reckoning.ts';
import { toRunLog } from './runlog.ts';
import { askToPersist } from './storage.ts';
import { audio, go, lastResult, profile, stage, updateProfile } from './store.ts';
import type { CrossingView, HeldCharm, Offer, Phase } from './view.ts';

/** The pull gets at least this long before the next line starts. A press skips it. */
const BEAT_MS = 900;
/** The Weave stays up this long after it lands. */
const WEAVE_MS = 560;
/** A space this soon after the last word is habit, not a wish to move on. */
const HABIT_MS = 350;
/** The last pull stays up this long after its Weave lands, to be enjoyed. */
const HOLD_MS = 1500;
/** A look at the mended cloth once the guardian has gone. */
const MENDED_MS = 400;
/** The soft beat waits for someone who has stopped, and starts again with their next press. */
const BEAT_REST_MS = 3000;
/** The longest pause that counts as time. Anything longer is the learner being away. */
const LONGEST_GAP_MS = 10_000;
/** A newcomer takes in one new idea a crossing. A card left out comes at a later one. */
const CARDS_A_CROSSING = 1;
/** Cards this few lines apart would read as two in a row. */
const CARD_GAP = 2;
const TYPABLE =
  /^(Key[A-Z]|Digit\d|Space|Semicolon|Quote|Slash|Comma|Period|Bracket(Left|Right)|Backslash|IntlBackslash|Minus|Equal|Backquote|CapsLock|Backspace)$/;

export interface Session {
  readonly view: Signal<CrossingView>;
  readonly seed: number;
  /** Share of the sky already woven when this crossing began. */
  readonly mended: number;
  /** Takes a charm on offer, in place of `drop` when there is no room. */
  take(id: CharmId, drop?: CharmId): void;
  /** Keeps the charms as they are, when there is no room for more. */
  skip(): void;
  reroll(): void;
  /** Puts the card away and goes on. */
  carryOn(): void;
  pause(): void;
  resume(): void;
  /** Ends early. The practice is kept and nothing moves on. */
  leave(): void;
  destroy(): void;
}

/** The crossing under way, if any. It outlives the screen so the almanac can be opened from pause. */
export const session = signal<Session | null>(null);

const phase = loadPhase();

const HAND_MOVED = 'Your hand may have moved. Find the little bumps on F and J.';
/** Keys that are the browser's own, and so don't cut the reckoning short. */
const BROWSER_KEY = /^F\d+$/;

/** A line with no help that still helps someone stuck. */
const rescues = (plan: LinePlan | null): boolean => plan?.help.ifIdle?.sinceRight === true;

export function startSession(practiceLevel?: number, focus?: readonly Key[]): Session {
  const first = profile.value;
  if (!first) throw new Error('No profile loaded');
  const opening: Profile = first;
  const seed = (Math.random() * 0x7fffffff) | 0;
  const run = startRun(phase, {
    record: first.learner,
    now: clock.now(),
    seed,
    ...(practiceLevel === undefined ? {} : { practiceLevel }),
    ...(focus === undefined ? {} : { focus }),
  });
  const firstEver = first.game.crossings === 0;
  const finalIsle = phase.levels.length;
  /** The last isle's practice is being filled: its story, told over the isle before's lines. */
  const filling = run.isle !== run.level;
  /** What the screens speak of yet, going by how far the learner had got on setting out. */
  const known = shows(phase, first.learner, first.game.crossings);
  /** The visit these charms belong to: the sitting this crossing opens in. */
  const { sitting } = sittingAt(phase, first.learner, clock.now());
  const voyage = voyageIn(first.game, sitting);
  /**
   * The Weave a line to set the marks by, for this many charms. For an old save, or a first visit
   * with nothing before it: what it had, or a share of the best line ever.
   */
  const rateFor = (held: number) =>
    barFor(first.game.isleMarks ?? {}, run.isle, held) ||
    latestFor(first.game.isleRate, run.isle) ||
    first.game.bestLine * 0.6;
  const crossing = createCrossing({
    level: run.isle,
    seed,
    // Dealt from the save, so a reload at the cards shows the same ones.
    draftSeed: first.createdAt + first.game.crossings * 1000 + run.isle,
    charmsKnown: first.game.charmsKnown,
    town: first.game.town,
    keysInPlay: metKeys(phase, run.level),
    weakestKey: weakKeys(first.learner)[0] ?? null,
    goal: phase.levels[run.level - 1]?.settings.goal ?? 'none',
    topLine: first.game.topLine ?? 0,
    finalIsle: run.isle === finalIsle,
    practice: run.mode === 'practice' && !filling,
    held: voyage.charms,
    // One pick a crossing: leaving early doesn't earn another.
    // Cards speak of Tension, so charms wait until the sum has been explained. The first cold
    // opening has its own card, so the charms' first one waits a crossing for it.
    pick:
      known.charms &&
      explained(first.game.tips).sum &&
      voyage.picked !== first.game.crossings &&
      !(
        run.length.warmup > 0 &&
        ['tut-kept', 'tut-voyage'].every((id) => !first.game.tips.includes(id))
      ),
    last: voyage.last,
    bests: first.game.isleHeld ?? {},
    fewest: run.length.fewest,
    ...(known.marks ? { rateFor } : {}),
    warmup: run.length.warmup,
    lastOpening: first.game.lastOpening ?? [],
  });

  // The engine sends the learner back to an older isle while a star gate is shut.
  const gate =
    practiceLevel === undefined && run.mode === 'practice' ? starGate(phase, first.learner) : null;

  let plan: LinePlan | null = run.nextLine();
  /** The next line has been shown but not yet started. */
  let waiting = true;
  let requirementsBefore = run.requirements();
  /** What the isle asked on setting out, for the results to show the change. */
  const onSettingOut = requirementsBefore;
  let resumeTo: Phase = 'ready';
  let shift = 0;
  let lastT: number | null = null;
  let pausedAt = 0;
  /** When the last right letter went in, or the line began: a rescue counts from here. */
  let rightAt = 0;
  let pulls = 0;
  let pulledAt = 0;
  /** The sum being read out at the pull. */
  let counting: ReturnType<typeof setTimeout>[] = [];
  let idle: ReturnType<typeof setTimeout> | undefined;
  let beat: ReturnType<typeof setTimeout> | undefined;
  let beatRest: ReturnType<typeof setTimeout> | undefined;
  let help: HelpDirective = { now: [], ifIdle: null };
  let said = '';
  const fired = new Map<CharmId, number>();
  let ended = false;
  /** How the crossing came out, once it is over. */
  let outcome: RunSummary['outcome'] = 'keep going';
  /** Every line's Weave, for the reckoning. */
  const wovenLines: WovenLine[] = [];
  let stitches = 0;
  /** Dust already in the save. It goes in line by line, so closing the tab loses none of it. */
  let banked = 0;
  let cards = 0;
  /** Lines woven when the last card was shown. */
  let cardAt = -CARD_GAP;
  /** The card on screen. It counts as seen only once the player has put it away. */
  let card: string | null = null;
  /** Where a card goes when it is put away. */
  let afterCard: 'ready' | 'typing' = 'ready';
  const cardGate = createQuietGate();
  const reckonGate = createQuietGate();
  /** When a key last went down that was meant for a line. */
  let typedAt = Number.NEGATIVE_INFINITY;
  /** Someone still typing as the screen changes must not act on the new one. */
  const stillTyping = () => performance.now() - typedAt < QUIET_GAP_MS;
  const drillsMixups = phase.levels[run.level - 1]?.settings.pairs === 'own';
  /** The pairs the lines are built from just now, the same ones the engine picks. */
  const drilling = () =>
    drillsMixups ? confusedPairs(run.record()).slice(0, phase.mixupPairs) : [];
  const intro = first.runs.some((r) => r.level === run.isle) ? null : isleIntro(phase, run.isle);
  /** New keys come after the warm-up, so their introduction waits until it is over. */
  let later = plan?.cold && intro?.keys.length ? intro : null;

  /** As many lines as the thread shows: no more than the rules will ask for, as things stand. */
  const lineCount = (knots: readonly Requirement[], next: number): number =>
    knots.length > 0 && knots.every((k) => k.met || k.kind === 'runs')
      ? Math.min(run.length.most, Math.max(run.length.fewest, next))
      : run.length.most;

  const withColours = (ids: readonly CharmId[]): HeldCharm[] =>
    ids.flatMap((id, i) => {
      const charm = charmById(id);
      const colour = CHARM_COLOURS[i % CHARM_COLOURS.length] as string;
      return charm ? [{ ...charm, fired: fired.get(id) ?? 0, colour }] : [];
    });

  const view = signal<CrossingView>({
    phase: 'ready',
    level: run.isle,
    // There is practice still owed to show as knots, so it is not a plain replay.
    mode: filling ? 'level' : run.mode,
    gate,
    text: plan?.text ?? '',
    parts: plan?.parts ?? [],
    show: plan?.display.show ?? 'line',
    cursor: 0,
    missed: new Set(),
    wrongs: 0,
    cold: plan?.cold ?? false,
    rescue: rescues(plan),
    help: [],
    message: null,
    thread: 0,
    tension: 1,
    dust: 0,
    pull: null,
    stitch: null,
    reckoning: null,
    woven: 0,
    lines: lineCount(requirementsBefore, 0),
    early: false,
    marks: crossing.marks && { ...crossing.marks },
    charms: withColours(crossing.loom.charms),
    knots: requirementsBefore,
    loosened: new Set(),
    keys: first.learner.keys,
    pending: {},
    drilling: drilling(),
    leaving: false,
    cards: null,
    rerolls: crossing.rerolls,
    homed: { f: false, j: false },
    tip: null,
    explained: explained(first.game.tips),
    intro: later ? null : intro,
    bark: null,
    announce: '',
  });

  const set = (change: Partial<CrossingView>) => {
    view.value = { ...view.value, ...change };
  };

  /** Charms just paid out: their pills flash. */
  function paid(events: readonly GameEvent[]): Pick<CrossingView, 'charms'> {
    for (const event of events) {
      if (event.type === 'charm') fired.set(event.id, (fired.get(event.id) ?? 0) + 1);
    }
    return { charms: view.value.charms.map((c) => ({ ...c, fired: fired.get(c.id) ?? 0 })) };
  }

  /** The sum as it stands while a line is typed. */
  function running(): Pick<CrossingView, 'thread' | 'tension'> {
    const { thread, tension, charmThread, charmTension } = crossing.loom;
    return { thread: thread - charmThread, tension: tension - charmTension };
  }

  /** The save with the voyage as it now stands. `picked` marks this crossing's pick as made. */
  function keepVoyage(game: GameSave, picked = false): GameSave {
    return {
      ...game,
      voyage: {
        sitting,
        charms: [...crossing.loom.charms],
        picked: picked ? game.crossings : voyageIn(game, sitting).picked,
        last: crossing.last,
      },
    };
  }
  function emit(events: readonly GameEvent[], missSound = true): void {
    stage.value?.handle(events);
    const sound = () => audio.value?.handle(events, { missSound });
    // A pull is many voices to set up, and none sounds at once: the key's own frame goes first.
    if (events.some((e) => e.type === 'pull')) setTimeout(sound, 0);
    else sound();
  }

  // ---------------------------------------------------------------- words around the line

  const cardJustShown = () => view.value.woven - cardAt < CARD_GAP;

  /** Shows a tutorial card for this moment, once ever. */
  function teach(trigger: TutorialTrigger): boolean {
    if (cards >= CARDS_A_CROSSING || cardJustShown()) return false;
    const step = tutorialSteps(phase, trigger, profile.value?.game.tips ?? [])[0];
    if (!step) return false;
    cards++;
    cardAt = view.value.woven;
    card = step.id;
    set({
      tip: { title: step.title, text: step.text },
      explained: explained([...(profile.value?.game.tips ?? []), step.id]),
    });
    return true;
  }

  function putAway(): void {
    if (card) seen(card);
    card = null;
  }

  /** Stops for the card just shown, until it is put away. */
  function holdFor(next: 'ready' | 'typing'): void {
    afterCard = next;
    clearTimeout(idle);
    cardGate.close(performance.now());
    set({ phase: 'card' });
  }

  function carryOn(): void {
    if (view.value.phase !== 'card') return;
    putAway();
    set({ phase: afterCard, tip: null });
    if (afterCard !== 'typing') return;
    lay();
    // A card can fall where a draft is due, and the draft still gets its turn.
    if (!offerDraft()) activate();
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
      isle: run.level,
      game: p.game,
      quiet: !known.advisor,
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
    // The card about kept keys speaks of lines with no help, so only a cold opening may show it,
    // and it comes first: that is the moment it explains.
    const taught =
      (plan?.cold && teach('second-sitting')) ||
      (gate && teach('first-gate')) ||
      (own !== null && teach(own));
    if (taught) {
      holdFor('ready');
      return;
    }
    // New keys have the ready screen to themselves.
    if (firstEver || intro?.keys.length) return;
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
    const gone = wait.sinceRight ? performance.now() - rightAt : 0;
    idle = setTimeout(() => {
      const now: HelpCue[] = [...help.now.filter((c) => c.key !== wait.cue.key), wait.cue];
      help = { now, ifIdle: null };
      set({ help: now });
    }, wait.afterMs - gone);
  }

  // ---------------------------------------------------------------- the flow of lines

  /** The level's soft beat, if it has one and the player wants it. */
  function soundBeat(): void {
    const wanted = profile.value?.settings.softBeat !== false;
    audio.value?.beat(wanted ? (plan?.display.beat ?? null) : null);
    clearTimeout(beatRest);
    beatRest = setTimeout(() => audio.value?.beat(null), BEAT_REST_MS);
  }

  function stopBeat(): void {
    clearTimeout(beatRest);
    audio.value?.beat(null);
  }

  /** Starts the line that is on screen. */
  function activate(): void {
    if (!plan) return;
    clearTimeout(beat);
    waiting = false;
    rightAt = performance.now();
    requirementsBefore = run.requirements();
    emit(crossing.lineStart(plan.parts, plan.text));
    soundBeat();
    const { say } = plan.display;
    const fresh = say !== said;
    said = say;
    stopCounting();
    set({
      message: fresh && say ? say : null,
      // A new line's Thread is bare; Tension is what has been carried.
      thread: 0,
      tension: crossing.loom.tension,
      loosened: new Set(),
    });
    showHelp(plan.help);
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
      cold: plan?.cold ?? false,
      rescue: rescues(plan),
      drilling: drilling(),
      help: [],
      tip: null,
      stitch: null,
    });
    waiting = true;
    clearTimeout(idle);
  }

  const offers = (dealt: readonly Charm[]): Offer[] =>
    dealt.map((charm) => {
      if (!crossing.full) return { charm, would: crossing.preview(charm.id), swaps: [] };
      const swaps = crossing.loom.charms.map((id) => ({
        id,
        would: crossing.preview(charm.id, id),
      }));
      const best = swaps.reduce((a, b) => ((b.would?.to ?? 0) > (a.would?.to ?? 0) ? b : a));
      return { charm, would: best.would, swaps };
    });

  function offerDraft(): boolean {
    // A pick is a stop too, so it never follows hard on a card.
    if (cardJustShown()) return false;
    const dealt = crossing.draft();
    if (!dealt) return false;
    setNavEnabled(true);
    guardNav(600);
    if (stillTyping()) holdNav();
    clearTimeout(idle);
    stopCounting();
    set({ phase: 'draft', cards: offers(dealt), pull: null, rerolls: crossing.rerolls });
    teach('first-draft');
    return true;
  }

  /** The pick is made, or passed up: it is saved, and the crossing goes on. */
  function picked(): void {
    // Choosing from under the charm card is reading it.
    putAway();
    updateProfile((p) => ({ ...p, game: keepVoyage(p.game, true) }));
    set({
      charms: withColours(crossing.loom.charms),
      marks: crossing.marks && { ...crossing.marks },
      cards: null,
      tip: null,
    });
    setNavEnabled(false);
    const { f, j } = view.value.homed;
    if (view.value.woven === 0 && !(f && j)) {
      set({ phase: 'ready' });
      greet();
    } else {
      set({ phase: 'typing' });
      activate();
    }
  }

  function stopCounting(): void {
    for (const timer of counting) clearTimeout(timer);
    counting = [];
  }

  /** The sum as it ends, for a player who didn't wait to hear it out. */
  function showWholeSum(): void {
    stopCounting();
    const { pull } = view.value;
    if (pull) set({ pull: { ...pull, at: pull.beats.length + 1 } });
  }

  /** Each charm has its beat, and then the Weave lands. */
  function readOut(charms: number): void {
    stopCounting();
    const at = (seconds: number, step: number) => {
      counting.push(
        setTimeout(() => {
          const { pull } = view.value;
          if (pull) set({ pull: { ...pull, at: step } });
        }, seconds * 1000),
      );
    };
    for (let i = 0; i < charms; i++) at(SUM_LEAD + SUM_STEP * i, i + 1);
    at(slamAt(charms), charms + 1);
  }

  /**
   * The card due before this line, if one is. What a line scores and what the pull does come first;
   * then whatever has just turned up on screen for the first time.
   */
  function lesson(): boolean {
    if (!plan) return false;
    const { explained: told, mode, loosened } = view.value;
    // The list shows the tick by itself; the why can wait until there is less that is new.
    const knotsShow = known.flavour && told.knots && mode === 'level' && loosened.size > 0;
    if (later && !plan.cold) {
      set({ tip: { title: later.title, text: later.lines.join(' ') } });
      later = null;
      cardAt = view.value.woven;
      return true;
    }
    // One new word at a time: the Weave by itself, then the sum that makes it.
    const sumDue = opening.game.crossings >= phase.showsFrom.sum;
    return (
      (plan.index >= 1 && !told.pull && teach('crossing1-line2')) ||
      (plan.index >= 1 && sumDue && !told.sum && teach('second-crossing')) ||
      (knotsShow && teach('loose-knots')) ||
      (told.pull && crossing.marks !== null && teach('marks'))
    );
  }

  /** The pull is over. A card, with the finished line still up; or a pick; or the next line. */
  function moveOn(): void {
    if (view.value.phase !== 'typing' || !waiting) return;
    clearTimeout(beat);
    showWholeSum();
    if (lesson()) {
      holdFor('typing');
      return;
    }
    lay();
    if (!offerDraft()) activate();
  }

  /** What a screen reader hears after a line, in words that have been explained. */
  function announceLine(
    { thread, tension, weave }: Extract<GameEvent, { type: 'pull' }>,
    knots: readonly Requirement[],
    allLoose: boolean,
  ): string {
    const known = view.value.explained;
    return [
      'Line done.',
      known.sum ? `${thread} thread times ${tension} tension is ${weave} weave.` : '',
      ...(known.knots ? knots.map((k) => `Knot untied: ${k.label}.`) : []),
      known.knots && allLoose ? 'Every knot is loose. Finish the crossing.' : '',
    ]
      .filter(Boolean)
      .join(' ');
  }

  function finishLine(score: LineScore): void {
    const after = run.requirements();
    const sound = plan?.display.sound ?? true;
    plan = run.nextLine();
    const events = crossing.lineEnd(score, requirementsBefore, after, !plan);
    emit(events, sound);
    const pulled = events.find((e) => e.type === 'pull');
    const knots = events.flatMap((e) => (e.type === 'knot' ? [e.requirement] : []));
    const allLoose = events.some((e) => e.type === 'allLoose');
    const woven = view.value.woven + 1;
    clearTimeout(idle);
    stopBeat();
    const earned = crossing.dust - banked;
    banked = crossing.dust;
    updateProfile((p) => ({
      ...p,
      // Read at Homerow if the tab is closed before the crossing is banked.
      midCrossing: true,
      learner: run.record(),
      // The most any line has shown is kept as it goes, so a crossing left early still counts.
      game: keepVoyage({
        ...p.game,
        dust: p.game.dust + earned,
        topLine: Math.max(p.game.topLine ?? 0, pulled?.weave ?? 0),
      }),
    }));

    let beats = 0;
    if (pulled) {
      const { thread, tension, weave, size, steps } = pulled;
      wovenLines.push({ weave, size });
      const { charms } = view.value;
      beats = steps.length;
      pulls += 1;
      pulledAt = performance.now();
      set({
        pull: {
          thread: thread - steps.reduce((n, step) => n + step.thread, 0),
          tension: tension - steps.reduce((n, step) => n + step.tension, 0),
          beats: steps.map((step) => ({
            ...step,
            colour: charms.find((c) => c.id === step.id)?.colour ?? '',
          })),
          at: 0,
          weave,
          id: pulls,
          size,
        },
        announce: announceLine(pulled, knots, allLoose),
      });
      readOut(beats);
    }
    set({
      ...paid(events),
      woven,
      lines: lineCount(crossing.knots, plan ? woven + 1 : woven),
      marks: crossing.marks && { ...crossing.marks },
      dust: crossing.dust,
      knots: crossing.knots,
      loosened: new Set(knots.map((k) => k.id)),
      keys: run.record().keys,
      pending: {},
      help: [],
      message: null,
      tip: null,
    });
    help = { now: [], ifIdle: null };
    bark('line', score);

    if (!plan) {
      // Ending before the thread is full is the good news it looks like.
      const early = woven < run.length.most;
      set({ phase: 'ending', early });
      if (early) audio.value?.ui('early');
      // Banked now, so a reload while the sky closes loses nothing. Only the move on waits.
      const ending = bank();
      outcome = ending.summary.outcome;
      askToPersist();
      beat = setTimeout(
        () => {
          const { departure, reckoning } = ending;
          if (departure) depart({ ...departure, reckoning });
          else addUp(reckoning);
        },
        slamAt(beats) * 1000 + HOLD_MS,
      );
      return;
    }
    // Leave the finished line up for a moment so the last letter is seen to land.
    waiting = true;
    beat = setTimeout(moveOn, Math.max(BEAT_MS, slamAt(beats) * 1000 + WEAVE_MS));
  }

  /** A clean word gets its stitch: the letters it covers, counted from the groups before it. */
  function stitchFor(events: readonly GameEvent[]): Partial<CrossingView> {
    const word = events.find((e) => e.type === 'group' && e.clean);
    if (word?.type !== 'group') return {};
    const { parts } = view.value;
    const from = parts.slice(0, word.index).reduce((n, part) => n + part.text.length + 1, 0);
    const to = from + (parts[word.index]?.text.length ?? 1) - 1;
    stitches += 1;
    return { stitch: { from, to, id: stitches } };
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
    const helped = help.now.some((c) => c.key === expected);
    const reply = run.press({ key, t, helped });
    if (reply.live === 'right') rightAt = performance.now();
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

    // The key fills as its letter goes in: a miss counts, a helped letter counts neither way.
    let { pending } = view.value;
    if (reply.live === 'right' && key === expected && (missed.has(cursor) || !helped)) {
      pending = { ...pending, [key]: [...(pending[key] ?? []), reply.cleanLetter] };
    }

    set({
      ...stitchFor(events),
      pending,
      cursor: reply.cursor,
      missed: marks,
      wrongs: reply.live === 'right' ? 0 : reply.handMoved ? wrongs : wrongs + 1,
      message,
      ...running(),
      dust: crossing.dust,
      ...paid(events),
      pull: null,
      bark: null,
      announce: reply.handMoved ? HAND_MOVED : view.value.announce,
    });

    if (reply.lineDone && reply.score) {
      finishLine(reply.score);
      return;
    }
    soundBeat();
    showHelp(reply.help);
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

  /**
   * The phase can end on a replay of any isle, but the only guardian left to go is the last one, so
   * the scene and the words move to its isle for the farewell. `before` is the record as it was.
   */
  function toLastIsle(before: LearnerRecord): void {
    const owed = startRun(phase, { record: before, now: clock.now(), seed }).requirements();
    const knots = owed.map((r) => ({ ...r, met: true, missing: [] }));
    set({ level: finalIsle, mode: 'level', gate: null, knots });
    const worn = profile.value?.game.worn ?? opening.game.worn;
    stage.value?.setScene({
      name: 'crossing',
      level: finalIsle,
      mended: self.mended,
      worn,
      seed,
      knots,
    });
  }

  interface Ending {
    summary: RunSummary;
    /** The guardian's going, if it goes: shown once the last pull has had its moment. */
    departure: { events: GameEvent[]; summary: RunSummary; before: LearnerRecord } | null;
    reckoning: Reckoning;
  }

  function depart(departure: NonNullable<Ending['departure']> & { reckoning: Reckoning }): void {
    const { events, summary, before, reckoning } = departure;
    if (summary.outcome === 'phase done' && view.value.level !== finalIsle) toLastIsle(before);
    emit(events);
    set({
      dust: crossing.dust,
      leaving: true,
      bark: null,
      announce: `${view.value.announce} The guardian moth leaves.`,
    });
    const still = profile.value?.settings.reduceMotion;
    const farewell = (still ? LEAVE_MS_REDUCED : LEAVE_MS) + MENDED_MS;
    beat = setTimeout(() => addUp(reckoning), farewell);
  }

  /** The crossing, added up in one short moment, and then the results. */
  function addUp(reckoning: Reckoning): void {
    const note = reckonNote(reckoning);
    set({
      reckoning,
      bark: null,
      announce: `This crossing wove ${reckoning.total}.${note ? ` ${note}.` : ''}`,
    });
    audio.value?.reckon(reckoning.lines.length, reckoning.best !== null);
    reckonGate.close(typedAt);
    beat = setTimeout(finish, RECKON_MS);
  }

  function bank(): Ending {
    const before = run.record();
    const { record, summary } = run.finish();
    // Practice can pass an isle travelled on from, and its guardian leaves then like any other.
    const beaten =
      summary.isle === summary.level &&
      summary.mode === 'practice' &&
      !before.phaseDone &&
      !before.passed.includes(summary.level) &&
      record.passed.includes(summary.level);
    const result = crossing.finish(beaten ? { ...summary, outcome: 'passed' } : summary);
    const departing = result.events.some((e) => e.type === 'guardianLeaves');
    const reckoning = reckon(
      wovenLines,
      run.length.fewest - run.length.warmup,
      run.isle,
      opening.game,
    );
    const ending: Ending = {
      summary,
      departure: departing ? { events: result.events, summary, before } : null,
      reckoning,
    };
    const p = profile.value;
    if (!p) return ending;
    const complete = plan === null;
    const log = toRunLog(summary, {
      at: clock.now(),
      sitting: record.sitting,
      weave: result.weave,
      dust: result.dust,
    });
    // The crossing that ends the phase turns up the last page, read at the finale, and no other.
    const last = summary.outcome === 'phase done' ? LAST_PAGE.id : null;
    const page =
      complete && !last && shows(phase, record).story
        ? turnsUp(p.game.pages, record, p.game.crossings + 1)
        : null;
    const found = [page?.id, last].filter((id) => id != null);
    const owed = result.dust - banked;
    banked = result.dust;
    updateProfile((now) => {
      const game = complete
        ? bankCrossing(now.game, { ...result, dust: owed })
        : { ...now.game, dust: now.game.dust + owed };
      return {
        ...now,
        midCrossing: false,
        learner: record,
        game: found.length ? { ...game, pages: [...game.pages, ...found] } : game,
        runs: summary.lines.length ? [...now.runs, log] : now.runs,
      };
    });
    if (complete) {
      const { dust, weave, topLine, felled, retied } = result;
      // Practice on an isle already passed has nothing to pass, so its results ask for nothing.
      const free =
        summary.mode === 'practice' &&
        summary.isle === summary.level &&
        (before.phaseDone || before.passed.includes(summary.level));
      const topBefore = opening.game.topLine ?? 0;
      lastResult.value = {
        summary: free ? { ...summary, requirements: [] } : summary,
        before: opening.learner.keys,
        asked: free ? [] : onSettingOut,
        taught: cards > 0,
        dust,
        weave,
        bestLine: topLine,
        felled,
        newRecord: topBefore > 0 && topLine > topBefore,
        reckoning,
        page: page?.id ?? null,
        retied,
        guardianLeft: departing,
      };
    }
    return ending;
  }

  function finish(): void {
    if (ended) return;
    destroy();
    guardNav(800);
    if (stillTyping()) holdNav();
    go({ name: outcome === 'phase done' ? 'finale' : 'results' });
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
    stopBeat();
    setNavEnabled(true);
    guardNav(250);
    // Someone still typing the line must not work the menu.
    holdNav();
    set({ phase: 'paused' });
  }

  function resume(): void {
    if (view.value.phase !== 'paused') return;
    shift += performance.now() - pausedAt;
    rightAt += performance.now() - pausedAt;
    set({ phase: resumeTo });
    setNavEnabled(resumeTo === 'draft');
    releaseNav();
    if (resumeTo === 'card') cardGate.close(performance.now());
    if (resumeTo !== 'typing') return;
    if (waiting) {
      moveOn();
    } else {
      soundBeat();
      armHelp();
    }
  }

  function onKey(e: KeyboardEvent): void {
    // Menus take their keys first and mark them used.
    if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
    // Any key goes straight on from the reckoning, and does nothing else. Keys still coming from
    // before it opened don't count.
    if (view.value.reckoning) {
      if (BROWSER_KEY.test(e.code)) return;
      e.preventDefault();
      if (reckonGate.holds(performance.now())) typedAt = performance.now();
      else if (!e.repeat) finish();
      return;
    }
    const now = view.value.phase;
    if (now === 'paused') return;
    if (e.code === 'Escape') {
      e.preventDefault();
      if (!e.repeat) pause();
      return;
    }
    if (!TYPABLE.test(e.code) && !(now === 'card' && e.code === 'Enter')) return;
    e.preventDefault();
    if (now === 'card') {
      // Typed straight on from the line, a key doesn't put the card away unread.
      const held = cardGate.holds(performance.now());
      if (!held && !e.repeat && (e.code === 'Space' || e.code === 'Enter')) carryOn();
      return;
    }
    if (now !== 'draft') typedAt = performance.now();
    if (e.repeat || now === 'draft' || now === 'ending') return;

    // The core dates sittings by the wall clock. After a long break it deals a cold line instead.
    const cold = run.wake(clock.now());
    if (cold) {
      plan = cold;
      lay();
      const stop = teach('second-sitting');
      // The key that brought them back hasn't seen this line, so it isn't judged.
      if (stop) holdFor(now === 'typing' ? 'typing' : 'ready');
      else if (now === 'typing') activate();
      if (stop || now === 'typing') return;
    }

    if (now === 'ready') {
      const { f, j } = view.value.homed;
      const homed = { f: f || e.code === 'KeyF', j: j || e.code === 'KeyJ' };
      set({ homed });
      if (homed.f && homed.j) {
        set({ phase: 'typing', bark: null, tip: null });
        // The new keys have been seen, so a pick held back for them is made now.
        if (!(view.value.intro?.keys.length && offerDraft())) activate();
      }
      return;
    }

    if (keyFromCode(e.code).length !== 1) {
      stray(keyFromCode(e.code));
      return;
    }
    if (waiting) {
      // A space typed out of habit after the last word is not a mistake.
      if (e.code === 'Space' && performance.now() - pulledAt < HABIT_MS) return;
      // Pressing on skips the rest of the pull. The press counts if it is the new line's first
      // letter. It can't be a miss: the line it would be judged on had not been seen.
      moveOn();
      if (view.value.phase !== 'typing' || waiting) return;
      if (keyFromCode(e.code) !== view.value.text[0]) return;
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
    stopCounting();
    window.removeEventListener('keydown', onKey);
    document.removeEventListener('visibilitychange', onVisibility);
    stopBeat();
    stage.value?.setAnchors(() => null);
    setNavEnabled(true);
    if (session.value === self) session.value = null;
  }

  const self: Session = {
    view,
    seed,
    mended: homeIsles(first.learner).length / phase.levels.length,
    take(id, drop) {
      crossing.take(id, drop);
      if (!crossing.loom.charms.includes(id)) return;
      audio.value?.ui('choose');
      picked();
    },
    skip() {
      if (!crossing.full || !view.value.cards) return;
      crossing.skip();
      audio.value?.ui('back');
      picked();
    },
    reroll() {
      const dealt = crossing.reroll();
      if (dealt) set({ cards: offers(dealt), rerolls: crossing.rerolls });
    },
    carryOn,
    pause,
    resume,
    leave,
    destroy,
  };

  window.addEventListener('keydown', onKey);
  document.addEventListener('visibilitychange', onVisibility);
  audio.value?.music('crossing');
  setNavEnabled(false);

  // New keys are shown before a charm is picked: the pick then waits until F and J are pressed.
  if (view.value.intro?.keys.length || !offerDraft()) greet();

  session.value = self;
  return self;
}
