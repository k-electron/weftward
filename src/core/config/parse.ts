/** Reads a phase file. Turns away anything the engine does not know, and says where. */
import { parse as parseYaml } from 'yaml';
import { ALL } from '../layout.ts';
import type { MoveKind, ReadKind } from '../types.ts';
import { apply } from './apply.ts';
import type {
  Help,
  HelpLayer,
  HelpRule,
  Layer,
  Level,
  PassRules,
  Phase,
  PhaseSettings,
  Reactions,
  Settings,
  Step,
} from './types.ts';

export class ConfigError extends Error {
  readonly problems: string[];
  constructor(problems: string[]) {
    super(problems.join('\n'));
    this.name = 'ConfigError';
    this.problems = problems;
  }
}

const MOVES: MoveKind[] = [
  'rock',
  'roll',
  'pair',
  'mirror',
  'cross',
  'single',
  'any',
  'hand',
  'mixup',
];
const KINDS: ReadKind[] = ['piece', 'nonsense', 'word', 'phrase'];
const CHOICES = ['met', 'new', 'old', 'known', 'weak'];

type Raw = Record<string, unknown>;

interface RawWhen {
  rough: { below?: number; set: Layer } | null;
  handMoved: Layer;
  stuck: Reactions['stuck'];
  noMixups: Layer;
}

/** Collects problems so one run of the checker reports all of them. */
class Reader {
  readonly problems: string[] = [];
  private readonly recipes = new Map<string, Raw>();

  say(where: string, what: string): void {
    this.problems.push(`${where}: ${what}`);
  }

  map(value: unknown, where: string, what: string): Raw {
    if (value && typeof value === 'object' && !Array.isArray(value)) return value as Raw;
    this.say(where, `${what} needs a list of settings`);
    return {};
  }

  number(value: unknown, where: string, what: string, least = 0): number {
    if (typeof value === 'number' && Number.isFinite(value) && value >= least) return value;
    this.say(where, `${what} needs a number of at least ${least}, not “${String(value)}”`);
    return least;
  }

  share(value: unknown, where: string, what: string): number {
    const share = this.number(value, where, what);
    if (share > 1) this.say(where, `${what} is a share, from 0 to 1`);
    return share;
  }

  /** YAML 1.2 reads yes, no, on and off as words, so they are turned into booleans here. */
  flag(value: unknown, where: string, what: string): boolean {
    if (value === true || value === 'yes' || value === 'on') return true;
    if (value === false || value === 'no' || value === 'off') return false;
    this.say(where, `${what} needs yes or no, not “${String(value)}”`);
    return false;
  }

  text(value: unknown, where: string, what: string): string {
    if (typeof value === 'string') return value;
    this.say(where, `${what} needs words`);
    return '';
  }

  oneOf<T extends string>(value: unknown, list: readonly T[], where: string, what: string): T {
    const found = list.find((item) => item === value);
    if (found !== undefined) return found;
    this.say(where, `${what} can be ${list.join(', ')}, not “${String(value)}”`);
    return list[0] as T;
  }

  keys(value: unknown, where: string, what: string): string[] {
    const keys = [...this.text(value, where, what)];
    for (const key of keys) {
      if (!ALL.includes(key)) this.say(where, `${what}: there is no key “${key}” in this phase`);
    }
    return keys;
  }

  /** Turns away names in `raw` that are not on the list. */
  only(raw: Raw, known: readonly string[], where: string, noun = 'setting'): void {
    for (const name of Object.keys(raw)) {
      if (!known.includes(name)) this.say(where, `no ${noun} named “${name}” exists in the engine`);
    }
  }

  private weights<T extends string>(
    value: unknown,
    known: readonly T[],
    where: string,
    noun: string,
  ): Partial<Record<T, number>> {
    const raw = this.map(value, where, noun);
    this.only(raw, known, where, noun);
    const out: Partial<Record<T, number>> = {};
    for (const name of known) {
      if (name in raw) out[name] = this.number(raw[name], where, name);
    }
    return out;
  }

  addRecipe(name: string, raw: unknown): void {
    this.recipes.set(name, this.map(raw, `recipe ${name}`, 'a recipe'));
    this.step(raw, `recipe ${name}`);
  }

  /** A step, a recipe or a cold start: settings, how many lines, and maybe a recipe to build on. */
  step(value: unknown, where: string): Step {
    let raw = this.map(value, where, 'a step');
    if ('use' in raw) {
      const { use, ...rest } = raw;
      const recipe = this.recipes.get(String(use));
      if (!recipe) this.say(where, `there is no recipe called “${String(use)}”`);
      raw = { ...recipe, ...rest };
    }
    const { lines, ...rest } = raw;
    return {
      count: lines === undefined ? null : this.number(lines, where, 'lines', 1),
      set: this.layer(rest, where),
    };
  }

  layer(raw: Raw, where: string): Layer {
    const out: Layer = {};
    for (const [name, value] of Object.entries(raw)) {
      if (!this.setting(out, name, value, where)) {
        this.say(where, `no setting named “${name}” exists in the engine`);
      }
    }
    return out;
  }

  /** Reads one of the settings every level, step and reaction shares. */
  private setting(out: Layer, name: string, value: unknown, where: string): boolean {
    switch (name) {
      case 'keys': {
        const choice = this.text(value, where, name);
        if (!CHOICES.includes(choice)) this.keys(choice, where, name);
        out.keys = choice;
        return true;
      }
      case 'goal':
        out.goal = this.oneOf(value, ['none', 'same hand', 'mix-ups', 'readable'], where, name);
        return true;
      case 'moves':
        out.moves = this.weights(value, MOVES, where, 'move');
        return true;
      case 'kinds':
        out.kinds = this.weights(value, KINDS, where, 'kind of text');
        return true;
      case 'read':
        out.read = this.share(value, where, name);
        return true;
      case 'longest':
        out.longest = this.number(value, where, name, 1);
        return true;
      case 'size':
        out.size = this.number(value, where, name, 1);
        return true;
      case 'pairs':
        out.pairs = this.pairs(value, where);
        return true;
      case 'extra': {
        out.extra = {};
        for (const [key, weight] of Object.entries(this.map(value, where, name))) {
          this.keys(key, where, name);
          out.extra[key] = this.number(weight, where, `extra ${key}`);
        }
        return true;
      }
      case 'feed':
        out.feed = this.flag(value, where, name);
        return true;
      case 'owed':
        out.owed = value === 'off' || value === false ? null : this.share(value, where, name);
        return true;
      case 'show':
        out.show = this.oneOf(value, ['line', 'phrase'], where, name);
        return true;
      case 'sound':
        out.sound = this.flag(value, where, name);
        return true;
      case 'beat':
        out.beat = value === 'off' || value === false ? null : this.number(value, where, name, 1);
        return true;
      case 'step_in':
        out.stepIn = this.number(value, where, name, 1);
        return true;
      case 'say':
        out.say = this.text(value, where, name);
        return true;
      case 'help':
        out.help = this.help(value, where);
        return true;
      case 'rescue': {
        const raw = this.map(value, where, name);
        this.only(raw, ['misses', 'wait'], where, 'rescue setting');
        out.rescue = {
          misses: this.number(raw.misses, where, 'rescue misses', 1),
          wait: this.number(raw.wait, where, 'rescue wait', 1),
        };
        return true;
      }
      default:
        return false;
    }
  }

  private pairs(value: unknown, where: string): Settings['pairs'] {
    if (value === 'none' || value === 'own') return value;
    if (!Array.isArray(value)) {
      this.say(where, 'pairs can be none, own, or a list like [sd, lk]');
      return 'none';
    }
    return value.map((pair) => {
      const keys = this.keys(pair, where, 'pairs');
      if (keys.length !== 2) this.say(where, `pairs: “${String(pair)}” is not two keys`);
      return keys.join('');
    });
  }

  private help(value: unknown, where: string): HelpLayer {
    if (value === 'off' || value === false) return { on: false };
    const raw = this.map(value, where, 'help');
    this.only(
      raw,
      ['new', 'settling', 'solid', 'first', 'leave', 'swapped'],
      where,
      'help setting',
    );
    const out: HelpLayer = { on: true };
    for (const state of ['new', 'settling', 'solid'] as const) {
      if (state in raw) out[state] = this.helpRule(raw[state], `${where}, help for ${state} keys`);
    }
    for (const name of ['first', 'leave', 'swapped'] as const) {
      if (name in raw) out[name] = this.number(raw[name], where, `help ${name}`);
    }
    return out;
  }

  private helpRule(value: unknown, where: string): Partial<HelpRule> {
    const raw = this.map(value, where, 'help');
    this.only(raw, ['wait', 'times', 'misses', 'show'], where, 'help setting');
    const out: Partial<HelpRule> = {};
    for (const name of ['wait', 'times', 'misses'] as const) {
      if (name in raw) out[name] = this.number(raw[name], where, name);
    }
    if ('show' in raw) {
      out.show = this.oneOf(raw.show, ['finger and key', 'finger'], where, 'show');
    }
    return out;
  }

  lines(value: unknown, where: string): [number, number] {
    if (Array.isArray(value) && value.length === 2) {
      const fewest = this.number(value[0], where, 'lines', 1);
      return [fewest, this.number(value[1], where, 'lines', fewest)];
    }
    this.say(where, 'lines needs the fewest and the most, like [5, 10]');
    return [5, 10];
  }

  pass(value: unknown, where: string): PassRules {
    const out: PassRules = {};
    for (const [name, raw] of Object.entries(this.map(value, where, 'pass'))) {
      switch (name) {
        case 'solid': {
          const which = this.text(raw, where, name);
          if (which !== 'new' && which !== 'all') this.keys(which, where, name);
          out.solid = which;
          break;
        }
        case 'unslipped':
          out.unslipped = this.oneOf(raw, ['old', 'all', 'none'], where, name);
          break;
        case 'moves':
          out.moves = this.oneOf(raw, ['all', 'none'], where, name);
          break;
        case 'pairs':
          out.pairs = this.oneOf(raw, ['own', 'none'], where, name);
          break;
        case 'kept':
          out.kept = this.oneOf(raw, ['all', 'none'], where, name);
          break;
        case 'noticed':
          out.noticed = this.flag(raw, where, name);
          break;
        case 'even':
        case 'pace':
        case 'runs':
        case 'total':
        case 'sessions':
          out[name] = this.number(raw, where, name);
          break;
        case 'score':
        case 'fade':
          out[name] = this.share(raw, where, name);
          break;
        default:
          this.say(where, `no test named “${name}” exists in the engine`);
      }
    }
    return out;
  }

  /** `when` as written: each signal on its own, so a level can change one part of it. */
  when(value: unknown, where: string): Partial<RawWhen> {
    const out: Partial<RawWhen> = {};
    for (const [signal, raw] of Object.entries(this.map(value, where, 'when'))) {
      const at = `${where}, ${signal}`;
      if (signal === 'rough') {
        if (raw === 'off') {
          out.rough = null;
          continue;
        }
        const { below, ...rest } = this.map(raw, at, signal);
        out.rough = { set: this.layer(rest, at) };
        if (below !== undefined) out.rough.below = this.share(below, at, 'below');
      } else if (signal === 'hand moved') {
        out.handMoved = this.layer(this.map(raw, at, signal), at);
      } else if (signal === 'stuck') {
        out.stuck = Object.entries(this.map(raw, at, signal))
          .map(([after, change]) => ({
            after: this.number(Number(after), at, 'failed runs', 1),
            set: this.planLayer(this.map(change, at, signal), at),
          }))
          .sort((a, b) => a.after - b.after);
      } else if (signal === 'no mix-ups') {
        out.noMixups = this.planLayer(this.map(raw, at, signal), at);
      } else {
        this.say(where, `no signal named “${signal}” exists in the engine`);
      }
    }
    return out;
  }

  /** A change for a whole run, which may also change the steps, the length and the test. */
  private planLayer(raw: Raw, where: string): Layer {
    const { steps, lines, pass, ...rest } = raw;
    const out = this.layer(rest, where);
    if (steps !== undefined) out.steps = this.steps(steps, where);
    if (lines !== undefined) out.lines = this.lines(lines, where);
    if (pass !== undefined) out.pass = this.pass(pass, where);
    return out;
  }

  steps(value: unknown, where: string): Step[] {
    if (!Array.isArray(value) || value.length === 0) {
      this.say(where, 'steps needs a list');
      return [{ count: null, set: {} }];
    }
    return value.map((step, i) => this.step(step, `${where}, step ${i + 1}`));
  }
}

/** Parts of a level or the defaults that are about the run, not one line. */
const RUN_SETTINGS = [
  'name',
  'new',
  'start',
  'steps',
  'lines',
  'opens',
  'needs_stars',
  'when',
  'pass',
  'carry_after',
];

/** A level or the defaults, before they are put together. */
interface Block {
  layer: Layer;
  raw: Raw;
  when: Partial<RawWhen>;
  pass: PassRules;
}

function block(reader: Reader, value: unknown, where: string): Block {
  const raw = reader.map(value, where, where);
  const perLine = Object.entries(raw).filter(([name]) => !RUN_SETTINGS.includes(name));
  const layer = reader.layer(Object.fromEntries(perLine), where);
  if (raw.lines !== undefined) layer.lines = reader.lines(raw.lines, where);
  return {
    layer,
    raw,
    when: raw.when === undefined ? {} : reader.when(raw.when, where),
    pass: raw.pass === undefined ? {} : reader.pass(raw.pass, where),
  };
}

function mergeRough(base: RawWhen['rough'] | undefined, over: RawWhen['rough'] | undefined) {
  if (over === undefined) return base;
  if (over === null) return null;
  return { ...base, ...over, set: { ...base?.set, ...over.set } };
}

const BLANK_RULE: HelpRule = { wait: 1, times: 2, misses: 1, show: 'finger' };
const BLANK_HELP: Help = {
  on: false,
  new: BLANK_RULE,
  settling: BLANK_RULE,
  solid: BLANK_RULE,
  first: 0,
  leave: 2,
  swapped: 2,
};
const BLANK: Settings = {
  keys: 'met',
  goal: 'none',
  moves: {},
  read: 0,
  kinds: {},
  longest: 9,
  pairs: 'none',
  extra: {},
  feed: true,
  owed: null,
  size: 0,
  show: 'line',
  sound: true,
  beat: null,
  stepIn: 3,
  say: '',
  help: BLANK_HELP,
  rescue: null,
  lines: [5, 10],
};

/** The defaults have to give every setting except `size`, which a level may give, and `rescue`. */
const NEEDED: [keyof Layer, string][] = Object.keys(BLANK)
  .filter((name) => name !== 'size' && name !== 'rescue')
  .map((name) => [name as keyof Layer, name === 'stepIn' ? 'step_in' : name]);

function level(reader: Reader, defaults: Block, value: unknown, number: number): Level {
  const where = `level ${number}`;
  const own = block(reader, value, where);
  const raw = { ...defaults.raw, ...own.raw };
  const settings = apply(apply(BLANK, defaults.layer), own.layer);
  if (!settings.size) reader.say(where, 'it needs a size');
  const rough = mergeRough(defaults.when.rough, own.when.rough);
  return {
    name: reader.text(raw.name, where, 'name'),
    newKeys: raw.new === undefined ? [] : reader.keys(raw.new, where, 'new'),
    settings,
    start: raw.start === 'none' ? null : reader.step(raw.start ?? {}, `${where}, start`),
    steps: reader.steps(raw.steps ?? [{}], where),
    opens: reader.oneOf(raw.opens ?? 'any time', ['any time', 'new session'], where, 'opens'),
    needsStars:
      raw.needs_stars === undefined ? 0 : reader.number(raw.needs_stars, where, 'needs_stars'),
    when: {
      rough: rough ? { below: rough.below ?? 0, set: rough.set } : null,
      handMoved: { ...defaults.when.handMoved, ...own.when.handMoved },
      stuck: own.when.stuck ?? defaults.when.stuck ?? [],
      noMixups: { ...defaults.when.noMixups, ...own.when.noMixups },
    },
    pass: { ...defaults.pass, ...own.pass },
    carryAfter:
      raw.carry_after === 'never' ? null : reader.number(raw.carry_after, where, 'carry_after', 1),
  };
}

function phaseSettings(reader: Reader, value: unknown): PhaseSettings {
  const raw = reader.map(value, 'phase', 'phase');
  reader.only(
    raw,
    [
      'name',
      'bars',
      'total',
      'stars',
      'may_leave_unfinished',
      'weights',
      'mixup_share',
      'mixup_pairs',
      'behind',
      'sitting_gap_hours',
      'shows_from',
      'book_after',
    ],
    'phase',
  );
  const group = (name: string, parts: readonly string[]): Raw => {
    const map = reader.map(raw[name], 'phase', name);
    reader.only(map, parts, `phase ${name}`);
    return map;
  };
  const numbers = <T extends string>(name: string, parts: readonly T[]): Record<T, number> => {
    const map = group(name, parts);
    return Object.fromEntries(
      parts.map((part) => [part, reader.number(map[part], 'phase', `${name} ${part}`)]),
    ) as Record<T, number>;
  };
  const total = group('total', ['presses', 'required']);
  const stars = group('stars', ['fine', 'judged']);
  const leave = Array.isArray(raw.may_leave_unfinished) ? raw.may_leave_unfinished : [];
  return {
    name: reader.text(raw.name, 'phase', 'name'),
    bars: numbers('bars', ['solid', 'settling', 'slipped', 'of']),
    total: {
      presses: reader.number(total.presses, 'phase', 'total presses'),
      required: reader.flag(total.required, 'phase', 'total required'),
    },
    stars: {
      fine: reader.share(stars.fine, 'phase', 'stars fine'),
      judged: reader.share(stars.judged, 'phase', 'stars judged'),
    },
    mayLeaveUnfinished: leave.map(String),
    weights: numbers('weights', ['new', 'settling', 'behind', 'pairs']),
    mixupShare: reader.share(raw.mixup_share, 'phase', 'mixup_share'),
    mixupPairs: reader.number(raw.mixup_pairs, 'phase', 'mixup_pairs', 1),
    behind: reader.number(raw.behind, 'phase', 'behind'),
    sittingGapHours: reader.number(raw.sitting_gap_hours, 'phase', 'sitting_gap_hours'),
    showsFrom: numbers('shows_from', [
      'advisor',
      'marks',
      'story',
      'sum',
      'charms',
      'book',
      'flavour',
    ]),
    bookAfter: reader.number(raw.book_after, 'phase', 'book_after'),
  };
}

/** Parses the text of a phase file. Throws `ConfigError` listing every problem found. */
export function parsePhase(text: string): Phase {
  let document: unknown;
  try {
    document = parseYaml(text);
  } catch (error) {
    throw new ConfigError([`the file can't be read: ${(error as Error).message}`]);
  }
  const reader = new Reader();
  const top = reader.map(document, 'file', 'the file');
  reader.only(top, ['phase', 'recipes', 'defaults', 'levels', 'filling'], 'file', 'part');
  const settings = phaseSettings(reader, top.phase);
  for (const [name, raw] of Object.entries(reader.map(top.recipes ?? {}, 'file', 'recipes'))) {
    reader.addRecipe(name, raw);
  }
  const defaults = block(reader, top.defaults, 'defaults');
  for (const [name, label] of NEEDED) {
    if (defaults.layer[name] === undefined) reader.say('defaults', `“${label}” is missing`);
  }
  const written = reader.map(top.levels, 'file', 'levels');
  if (
    Object.keys(written).length === 0 ||
    Object.keys(written).some((number, i) => Number(number) !== i + 1)
  ) {
    reader.say('levels', 'they need to be numbered 1, 2, 3 and so on');
  }
  const levels = Object.values(written).map((value, i) => level(reader, defaults, value, i + 1));
  const filling = reader.step(top.filling ?? {}, 'filling');
  if (reader.problems.length > 0) throw new ConfigError([...new Set(reader.problems)]);
  return { ...settings, levels, filling };
}
