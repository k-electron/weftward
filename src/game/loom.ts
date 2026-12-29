/**
 * Thread x Tension. What each press earns, which charms fire, and the pull. Thread is a line's own;
 * Tension carries from line to line. It only listens to the core's verdicts and never judges a press
 * itself.
 */
import type { Key, LinePart, PressReply } from '../core/types.ts';
import { charmById } from './charms.ts';
import type {
  CharmId,
  GameEvent,
  HookContext,
  LineRecord,
  LoomHook,
  LoomState,
  PullStep,
} from './types.ts';

interface Group {
  part: LinePart;
  start: number;
  end: number;
}

export interface LoomPress {
  events: GameEvent[];
  /** A clean, unhelped letter: its needle flies. */
  needle: boolean;
  /** A clean group just ended. */
  volley: boolean;
}

export interface LoomPull {
  thread: number;
  tension: number;
  times: number;
  weave: number;
  fullyClean: boolean;
  /** What each charm added, additions before multipliers. */
  steps: PullStep[];
  /** Charms that fired as the line ended. */
  events: GameEvent[];
  line: LineRecord;
}

export interface Loom {
  readonly state: LoomState;
  lineStart(parts: LinePart[], text: string): void;
  press(reply: PressReply, expected: Key, hit: string): LoomPress;
  /** A moved hand reached for this letter: it pays no Thread and its word adds no Tension. */
  handMoved(index: number): void;
  lineEnd(): LoomPull;
}

function layOut(parts: LinePart[]): Group[] {
  let at = 0;
  return parts.map((part) => {
    const group = { part, start: at, end: at + part.text.length - 1 };
    at += part.text.length + 1;
    return group;
  });
}

export function createLoom(weakestKey: Key | null): Loom {
  const state: LoomState = {
    thread: 0,
    tension: 1,
    charmThread: 0,
    charmTension: 0,
    weave: 0,
    bestLine: 0,
    line: 0,
    charms: [],
  };
  let groups: Group[] = [];
  let text = '';
  const earned = new Set<number>();
  const missed = new Set<number>();
  const clean = new Set<number>();
  /** Letters a moved hand was pressing for. */
  const moved = new Set<number>();
  const done = new Set<number>();
  let cleanGroups = 0;
  /** Clean groups in a row just now, and the most in a row this line. */
  let row = 0;
  let longestRun = 0;
  let cleanSpaces = 0;
  let tensionAtStart = 1;
  /** How each letter went, for weaving the line again. */
  let marks: string[] = [];
  let given: LinePart[] = [];
  /** What each charm has added to this line. */
  const added = new Map<CharmId, PullStep>();
  /** The letter being fought for, and presses made since it was missed. */
  let slip: { index: number; presses: number } | null = null;

  const context = (more: Partial<HookContext> = {}): HookContext => ({
    state,
    weakestKey,
    cleanGroups,
    groupsInLine: groups.length,
    longestRun,
    cleanSpaces,
    ...more,
  });

  /** Runs every held charm for one hook, in the order they were taken. */
  function fire(hook: LoomHook, ctx: HookContext, events: GameEvent[]): void {
    for (const id of state.charms) {
      const charm = charmById(id);
      if (charm?.hook !== hook) continue;
      const effect = charm.apply(ctx);
      if (!effect) continue;
      const { thread = 0, tension = 0, times = 1 } = effect;
      state.thread += thread;
      state.tension += tension;
      state.charmThread += thread;
      state.charmTension += tension;
      const sum = added.get(id) ?? { id, thread: 0, tension: 0, times: 1 };
      added.set(id, {
        id,
        thread: sum.thread + thread,
        tension: sum.tension + tension,
        times: sum.times * times,
      });
      events.push({ type: 'charm', id, effect });
    }
  }

  const groupAt = (index: number) => groups.findIndex((g) => index >= g.start && index <= g.end);

  function miss(index: number) {
    if (missed.has(index)) return;
    missed.add(index);
    slip = { index, presses: 0 };
  }

  function accept(index: number, key: Key, cleanLetter: boolean, out: LoomPress) {
    const g = groupAt(index);
    const group = groups[g];
    if (slip?.index === index) {
      if (slip.presses <= 2) {
        out.events.push({ type: 'recovered', index });
      }
      slip = null;
    }
    // A letter taken back and typed again, or once missed, adds nothing.
    if (!earned.has(index) && !missed.has(index) && !moved.has(index)) {
      earned.add(index);
      marks[index] = cleanLetter ? 'c' : 'h';
      state.thread += 1;
      out.events.push({ type: 'stitch', key, index, thread: state.thread });
      if (cleanLetter) {
        clean.add(index);
        out.needle = true;
        if (key === ' ') cleanSpaces += 1;
        fire(
          'letter',
          context({
            key,
            prevKey: text[index - 1],
            group: group?.part,
            groupIndex: group ? g : undefined,
            posInGroup: group ? index - group.start : undefined,
          }),
          out.events,
        );
      }
    }
    if (group && index === group.end && !done.has(g)) {
      done.add(g);
      const letters = Array.from({ length: group.part.text.length }, (_, i) => group.start + i);
      for (const i of letters) {
        if (moved.has(i)) marks[i] = 'v';
        else if (missed.has(i) && earned.has(i)) marks[i] = (marks[i] as string).toUpperCase();
      }
      const isClean = letters.every((i) => !missed.has(i) && !moved.has(i));
      if (isClean) {
        state.tension += 1;
        out.volley = true;
      }
      const cleanKeys = letters.filter((i) => clean.has(i)).map((i) => text[i] as Key);
      // Charms want every letter right first time with no help.
      const own = isClean && letters.every((i) => clean.has(i));
      if (own) cleanGroups += 1;
      row = own ? row + 1 : 0;
      longestRun = Math.max(longestRun, row);
      out.events.push({ type: 'group', index: g, clean: isClean, tension: state.tension });
      if (own) fire('group', context({ group: group.part, groupIndex: g, cleanKeys }), out.events);
    }
  }

  return {
    state,

    lineStart(parts, lineText) {
      groups = layOut(parts);
      text = lineText;
      given = parts;
      tensionAtStart = state.tension;
      marks = Array.from({ length: lineText.length }, () => 'm');
      added.clear();
      state.thread = 0;
      state.charmThread = 0;
      state.charmTension = 0;
      earned.clear();
      missed.clear();
      clean.clear();
      moved.clear();
      done.clear();
      cleanGroups = 0;
      row = 0;
      longestRun = 0;
      cleanSpaces = 0;
      slip = null;
    },

    handMoved(index) {
      moved.add(index);
    },

    press(reply, expected, hit) {
      const out: LoomPress = { events: [], needle: false, volley: false };
      if (reply.handMoved) out.events.push({ type: 'handMoved' });
      if (slip) slip.presses += 1;
      if (reply.live === 'right') {
        accept(reply.cursor - 1, expected, reply.cleanLetter, out);
      } else {
        if (reply.handMoved) moved.add(reply.cursor);
        // A real wrong key is still a miss on a letter the moved hand had already reached for.
        else if (reply.live === 'wrong' || moved.has(reply.cursor)) miss(reply.cursor);
        if (reply.live === 'lost') out.events.push({ type: 'lost', index: reply.cursor });
        else if (!reply.handMoved) {
          out.events.push({ type: 'miss', index: reply.cursor, expected, hit });
        }
      }
      if (reply.steppedBackTo !== null) {
        miss(reply.steppedBackTo);
        out.events.push({ type: 'stepBack', to: reply.steppedBackTo });
      }
      return out;
    },

    lineEnd() {
      const events: GameEvent[] = [];
      fire('line', context(), events);
      // The additions first, then the multipliers, each in the order the charms were taken.
      const steps = state.charms.flatMap((id) => added.get(id) ?? []);
      steps.sort((a, b) => Number(a.times !== 1) - Number(b.times !== 1));
      const times = steps.reduce((product, step) => product * step.times, 1);
      const weave = Math.round(state.thread * state.tension * times);
      for (const i of moved) marks[i] = 'v';
      state.weave += weave;
      state.bestLine = Math.max(state.bestLine, weave);
      state.line += 1;
      return {
        thread: state.thread,
        tension: state.tension,
        times,
        weave,
        fullyClean: missed.size === 0,
        steps,
        events,
        line: { parts: given, marks: marks.join(''), tension: tensionAtStart },
      };
    },
  };
}

/**
 * A finished line woven again through the loom, holding `charms` and starting at `tension`. It is
 * how a charm shows what it would have done, and how a line is judged apart from the Tension it
 * inherited.
 */
export function replay(
  line: LineRecord,
  charms: readonly CharmId[],
  tension: number,
  weakestKey: Key | null,
): LoomPull {
  const loom = createLoom(weakestKey);
  loom.state.charms = [...charms];
  loom.state.tension = tension;
  const text = line.parts.map((p) => p.text).join(' ');
  loom.lineStart(line.parts, text);
  const reply = (live: 'right' | 'wrong', cursor: number, cleanLetter: boolean): PressReply => ({
    live,
    cursor,
    steppedBackTo: null,
    lineDone: cursor === text.length,
    help: { now: [], ifIdle: null },
    sound: false,
    handMoved: false,
    cleanLetter,
  });
  for (let i = 0; i < text.length; i++) {
    const key = text[i] as Key;
    const mark = line.marks[i] as string;
    const press = (live: 'right' | 'wrong', clean: boolean) =>
      loom.press(reply(live, live === 'right' ? i + 1 : i, clean), key, key);
    if (mark === 'v') loom.handMoved(i);
    if (mark === 'm') press('wrong', false);
    // Right at first and missed later: it was paid for, and its word is not clean.
    press('right', mark === 'c' || mark === 'C');
    // Right at first and missed before its word ended: paid for, and the word is not clean.
    if (mark === 'C' || mark === 'H') press('wrong', false);
  }
  return loom.lineEnd();
}
