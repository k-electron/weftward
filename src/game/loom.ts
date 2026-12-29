/**
 * Thread x Tension. One line at a time: what each press earns, which charms fire, and the pull.
 * It only listens to the core's verdicts and never judges a press itself.
 */
import type { Key, LinePart, LineScore, PressReply } from '../core/types.ts';
import { charmById } from './charms.ts';
import type { GameEvent, HookContext, HookEffect, LoomHook, LoomState } from './types.ts';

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
  events: GameEvent[];
  weave: number;
  /** What this line's dust is multiplied by. */
  dustTimes: number;
}

export interface Loom {
  readonly state: LoomState;
  lineStart(parts: LinePart[], text: string): void;
  press(reply: PressReply, expected: Key, hit: string): LoomPress;
  /** A moved hand reached for this letter, so it earns nothing and breaks nothing. */
  handMoved(index: number): void;
  lineEnd(score: LineScore): LoomPull;
  /** Extra share of moths the held charms call for. */
  swarm(): number;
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
  /** Letters a moved hand was pressing for. They earn nothing and break nothing. */
  const moved = new Set<number>();
  const done = new Set<number>();
  let helped = 0;
  let cleanGroups = 0;
  let times = 1;
  let firstLineClean = false;
  /** The letter being fought for, and presses made since it was missed. */
  let slip: { index: number; presses: number; first: boolean } | null = null;
  let slippedInGroup = false;

  const context = (more: Partial<HookContext> = {}): HookContext => ({
    state,
    weakestKey,
    missesInLine: missed.size,
    helpedInLine: helped,
    cleanGroups,
    groupsInLine: groups.length,
    firstLineClean,
    ...more,
  });

  /** Runs every held charm for one hook, in the order they were taken. */
  function fire(hook: LoomHook, ctx: HookContext, events: GameEvent[]): HookEffect[] {
    const effects: HookEffect[] = [];
    for (const id of state.charms) {
      const charm = charmById(id);
      if (charm?.hook !== hook) continue;
      const effect = charm.apply(ctx);
      if (!effect) continue;
      state.thread += effect.thread ?? 0;
      state.tension += effect.tension ?? 0;
      times *= effect.times ?? 1;
      effects.push(effect);
      events.push({ type: 'charm', id, effect });
    }
    return effects;
  }

  const groupAt = (index: number) => groups.findIndex((g) => index >= g.start && index <= g.end);

  function miss(index: number) {
    if (missed.has(index)) return;
    missed.add(index);
    const inGroup = groupAt(index) >= 0;
    slip = { index, presses: 0, first: inGroup && !slippedInGroup };
    if (inGroup) slippedInGroup = true;
  }

  function accept(index: number, key: Key, cleanLetter: boolean, out: LoomPress) {
    const g = groupAt(index);
    const group = groups[g];
    if (slip?.index === index) {
      if (slip.presses <= 2) {
        out.events.push({ type: 'recovered', index });
        if (slip.first) fire('recover', context({ key, group: group?.part }), out.events);
      }
      slip = null;
    }
    // A letter taken back and typed again, or once missed, adds nothing.
    if (!earned.has(index) && !missed.has(index) && !moved.has(index)) {
      earned.add(index);
      state.thread += 1;
      out.events.push({ type: 'stitch', key, index, thread: state.thread });
      if (cleanLetter) {
        clean.add(index);
        out.needle = true;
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
      } else {
        helped += 1;
      }
    }
    if (group && index === group.end && !done.has(g)) {
      done.add(g);
      const letters = Array.from({ length: group.part.text.length }, (_, i) => group.start + i);
      const isClean = !letters.some((i) => missed.has(i));
      if (isClean) {
        cleanGroups += 1;
        state.tension += 1;
        out.volley = true;
      }
      out.events.push({ type: 'group', index: g, clean: isClean, tension: state.tension });
      const cleanKeys = letters.filter((i) => clean.has(i)).map((i) => text[i] as Key);
      // A group typed wholly with help showing still counts, but charms stay quiet.
      if (isClean && cleanKeys.length > 0) {
        fire('group', context({ group: group.part, groupIndex: g, cleanKeys }), out.events);
      }
    }
  }

  return {
    state,

    lineStart(parts, lineText) {
      groups = layOut(parts);
      text = lineText;
      state.thread = 0;
      state.tension = 1;
      earned.clear();
      missed.clear();
      clean.clear();
      moved.clear();
      done.clear();
      helped = 0;
      cleanGroups = 0;
      times = 1;
      slip = null;
      slippedInGroup = false;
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

    lineEnd(score) {
      const events: GameEvent[] = [];
      const ctx = context({ score });
      fire('line', ctx, events);
      const dustTimes = fire('dust', ctx, events).reduce((n, e) => n * (e.dustTimes ?? 1), 1);
      const weave = Math.round(state.thread * state.tension * times);
      const fullyClean = missed.size === 0;
      events.push({
        type: 'pull',
        thread: state.thread,
        tension: state.tension,
        times,
        weave,
        fullyClean,
      });
      if (state.line === 0) firstLineClean = fullyClean && helped === 0;
      state.weave += weave;
      state.bestLine = Math.max(state.bestLine, weave);
      state.line += 1;
      return { events, weave, dustTimes };
    },

    swarm() {
      return state.charms.reduce((share, id) => {
        const charm = charmById(id);
        return share + (charm?.hook === 'spawn' ? (charm.apply(context())?.swarm ?? 0) : 0);
      }, 0);
    },
  };
}
