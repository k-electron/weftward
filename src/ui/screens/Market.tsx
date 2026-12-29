/** Charmwright, town and shipyard. Dust changes how things look and score, never how typing is judged. */
import type { ComponentChildren } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { audio, back, go, profile, type Screen, stage, updateProfile } from '../../app/store.ts';
import { homeIsles, ISLES } from '../../content/isles.ts';
import { shows } from '../../content/shows.ts';
import { tutorialSteps } from '../../content/tutorial.ts';
import { metKeys } from '../../core/index.ts';
import { CHARMS, unlearned } from '../../game/charms.ts';
import { buyCharm, buyFinish, buyTown, FINISHES, TOWN, wear } from '../../game/shop.ts';
import type { Charm, Finish, GameSave, TownPiece } from '../../game/types.ts';
import { keyName } from '../book/analysis.ts';
import { PHASE } from '../book/phase.ts';
import { Dialog } from '../components/Dialog.tsx';
import { Dust } from '../components/Dust.tsx';
import { KeyHint } from '../components/KeyHint.tsx';
import { MoreBelow } from '../components/MoreBelow.tsx';
import { Portrait } from '../components/Portrait.tsx';
import { Tabs } from '../components/Tabs.tsx';
import { useHomeScene } from '../components/useScene.ts';
import { useScreenFocus } from '../components/useScreenFocus.ts';
import { RarityMark } from '../play/Rarity.tsx';
import { Bought, type Got } from './Bought.tsx';
import '../styles/screens.css';

type Tab = NonNullable<Extract<Screen, { name: 'market' }>['tab']>;

const TABS = [
  { id: 'charms', label: 'Charmwright' },
  { id: 'town', label: 'Town' },
  { id: 'shipyard', label: 'Shipyard' },
] as const;

const INTRO: Record<Tab, string> = {
  charms:
    'A charm is a small rule that changes your score. New ones join the three you pick from on a crossing.',
  town: 'Buildings go up on your isle. A few help with dust.',
  shipyard: 'Dye for your sail, hull and thread.',
};

const RARITIES = 'Common, fine, rare and storied say how seldom one turns up.';

const isleName = (level: number): string => ISLES.find((i) => i.level === level)?.name ?? '';

type Stock =
  | { state: 'sale'; cost: number }
  | { state: 'owned'; word: string }
  | { state: 'wear' }
  | { state: 'locked'; word: string };

interface RowProps {
  id: string;
  name: string;
  text: string;
  stock: Stock;
  armed: boolean;
  onPress: () => void;
  /** Called as the row is looked at and as it is left. */
  onLook?: (on: boolean) => void;
  children?: ComponentChildren;
  tag?: ComponentChildren;
}

/** One thing for sale. The whole row is the button, so it can be read by stepping onto it. */
function Row({ name, text, stock, armed, onPress, onLook, children, tag }: RowProps) {
  return (
    <li>
      <button
        type="button"
        class={`ware ware-${stock.state} ${armed ? 'is-armed' : ''}`}
        data-nav
        onClick={onPress}
        onFocus={() => onLook?.(true)}
        onBlur={() => onLook?.(false)}
        onPointerEnter={() => onLook?.(true)}
        onPointerLeave={() => onLook?.(false)}
      >
        <span class="ware-top">
          <span class="ware-name">{name}</span>
          {tag}
        </span>
        <span class="ware-text">{text}</span>
        {children}
        <span class="ware-price" aria-live="polite">
          {stock.state === 'sale' && (armed ? 'Press again to buy' : <Dust amount={stock.cost} />)}
          {stock.state === 'owned' && <>✓ {stock.word}</>}
          {stock.state === 'wear' && 'Yours · press to use'}
          {stock.state === 'locked' && <>{stock.word}</>}
        </span>
      </button>
    </li>
  );
}

export function Market({ tab: first = 'charms' }: { tab?: Tab }) {
  // The Charmwright opens with the first charms: before that its wares mean nothing.
  const [open] = useState(() => (profile.value ? shows(PHASE, profile.value.learner) : null));
  const charms = open?.charms ?? false;
  // A building that only does something for charms waits for them too.
  const town = TOWN.filter((t) => charms || !t.perk || t.perk === 'dustTenth');
  const tabs = charms ? TABS : TABS.filter((t) => t.id !== 'charms');
  const [tab, setTab] = useState<Tab>(!charms && first === 'charms' ? 'town' : first);
  // How dust works is said before anything can be bought with it.
  const [card, setCard] = useState(
    () => tutorialSteps(PHASE, 'first-market', profile.value?.game.tips ?? [])[0] ?? null,
  );
  const [armed, setArmed] = useState<string | null>(null);
  const [said, setSaid] = useState('');
  // Order is fixed for the visit: a row that moved on buying would take the focus with it.
  const [shelves] = useState(() => {
    const known = profile.value?.game.charmsKnown ?? [];
    return [
      CHARMS.filter((c) => !known.includes(c.id)).sort((a, b) => a.cost - b.cost),
      CHARMS.filter((c) => known.includes(c.id)),
    ] as const;
  });
  /** What was just bought, held up large for a moment. */
  const [got, setGot] = useState<Got | null>(null);
  /** Buildings' pictures, drawn when a row is armed so that they are ready when it is bought. */
  const [pictures] = useState(() => new Map<string, Promise<string | null>>());
  /** The finish being looked at, shown on the boat before it is bought. */
  const [preview, setPreview] = useState<string | null>(null);
  useHomeScene();
  useScreenFocus(card === null);
  const canvas = stage.value;
  useEffect(() => {
    canvas?.shipyard?.(tab === 'shipyard' ? { preview } : null);
  }, [canvas, tab, preview]);
  useEffect(() => () => canvas?.shipyard?.(null), [canvas]);

  const p = profile.value;
  if (!p) return null;
  const { game, learner } = p;
  const passed = homeIsles(learner);
  const taught = metKeys(PHASE, learner.level);

  const pick = (next: Tab) => {
    setTab(next);
    setArmed(null);
    setSaid('');
    setPreview(null);
  };

  const deny = (message: string) => {
    audio.value?.ui('deny');
    setSaid(message);
    setArmed(null);
  };

  /** First press arms, the second buys. */
  const press = (id: string, name: string, stock: Stock, buy: (g: GameSave) => GameSave): void => {
    if (stock.state === 'locked') {
      deny(stock.word);
      return;
    }
    if (stock.state === 'owned') {
      deny(`${name} is already yours.`);
      return;
    }
    if (stock.state === 'wear') {
      audio.value?.ui('choose');
      updateProfile((now) => ({ ...now, game: wear(now.game, id) }));
      setSaid(`${name} is on your shuttle.`);
      return;
    }
    const short = stock.cost - game.dust;
    if (short > 0) {
      deny(`You need ${short} more dust for ${name}.`);
      return;
    }
    if (armed !== id) {
      audio.value?.ui('choose');
      setArmed(id);
      if (TOWN.some((t) => t.id === id)) draw(id);
      setSaid('');
      return;
    }
    audio.value?.ui('buy');
    updateProfile((now) => ({ ...now, game: buy(now.game) }));
    setArmed(null);
    hold(id);
    setSaid(`${name} is yours.`);
  };

  function draw(id: string): Promise<string | null> {
    const drawn = pictures.get(id) ?? canvas?.picture?.(id) ?? Promise.resolve(null);
    pictures.set(id, drawn);
    return drawn;
  }

  /** A charm or a building gets its moment, from the row it was bought on. */
  function hold(id: string): void {
    const from = document.activeElement?.getBoundingClientRect();
    const charm = CHARMS.find((c) => c.id === id);
    const piece = TOWN.find((t) => t.id === id);
    if (charm) setGot({ kind: 'charm', charm, from });
    if (!piece) return;
    // If the picture is not in yet, the name is up at once all the same.
    setGot({ kind: 'piece', id, name: piece.name, from });
    void draw(id).then((url) => {
      if (url) setGot((now) => (now?.kind === 'piece' && now.id === id ? { ...now, url } : now));
    });
  }

  const charmStock = (c: Charm): Stock =>
    game.charmsKnown.includes(c.id)
      ? { state: 'owned', word: 'In the mix' }
      : { state: 'sale', cost: c.cost };

  const townStock = (t: TownPiece): Stock => {
    if (game.town.includes(t.id)) return { state: 'owned', word: 'Built' };
    if (t.afterLevel !== undefined && !passed.includes(t.afterLevel))
      return { state: 'locked', word: `Opens when ${isleName(t.afterLevel)} is mended` };
    return { state: 'sale', cost: t.cost };
  };

  const finishStock = (f: Finish): Stock => {
    if (game.worn[f.slot] === f.id) return { state: 'owned', word: 'On your shuttle' };
    if (game.finishes.includes(f.id)) return { state: 'wear' };
    if (f.afterLevel !== undefined && !passed.includes(f.afterLevel))
      return { state: 'locked', word: `Opens when ${isleName(f.afterLevel)} is mended` };
    return { state: 'sale', cost: f.cost };
  };

  const charmList = (list: readonly Charm[]) => (
    <ul class="wares">
      {list.map((c) => {
        const stock = charmStock(c);
        const missing = unlearned(c, taught);
        return (
          <Row
            key={c.id}
            id={c.id}
            name={c.name}
            text={c.text}
            stock={stock}
            armed={armed === c.id}
            onPress={() => press(c.id, c.name, stock, (g) => buyCharm(g, c.id))}
            tag={open?.flavour && <RarityMark rarity={c.rarity} />}
          >
            {missing.length > 0 && (
              <span class="ware-note">
                Shows up once you have learned {missing.map(keyName).join(' and ')}.
              </span>
            )}
          </Row>
        );
      })}
    </ul>
  );

  const slots = [
    ['sail', 'Sails'],
    ['hull', 'Hulls'],
    ['thread', 'Threads'],
  ] as const;

  return (
    <main class="market">
      <section class="panel market-panel" aria-label="Market">
        <header class="market-head">
          <button type="button" class="btn btn-back" data-nav data-nav-back onClick={back}>
            <span aria-hidden="true">‹</span> Back
          </button>
          <h1 class="heading">Market</h1>
          <Dust amount={game.dust} />
        </header>
        <Tabs tabs={tabs} now={tab} onPick={pick} label="Market stalls" />
        <p class="market-intro">
          {INTRO[tab]} {tab === 'charms' && open?.flavour && `${RARITIES} `}
          <strong>Nothing here makes typing easier.</strong>
        </p>
        <p class="market-said" role="status">
          {said}
        </p>
        <div class="market-body scroll" key={tab}>
          {tab === 'charms' && (
            <>
              <h2 class="shelf">To unlock</h2>
              {charmList(shelves[0])}
              <h2 class="shelf">You can be offered these</h2>
              {charmList(shelves[1])}
            </>
          )}
          {tab === 'town' && (
            <ul class="wares">
              {town.map((t) => {
                const stock = townStock(t);
                return (
                  <Row
                    key={t.id}
                    id={t.id}
                    name={t.name}
                    text={t.text}
                    stock={stock}
                    armed={armed === t.id}
                    onPress={() => press(t.id, t.name, stock, (g) => buyTown(g, t.id, passed))}
                  >
                    {open?.flavour && <span class="ware-lore">{t.lore}</span>}
                  </Row>
                );
              })}
            </ul>
          )}
          {tab === 'shipyard' && (
            <>
              {slots.map(([slot, title]) => (
                <div key={slot}>
                  <h2 class="shelf">{title}</h2>
                  <ul class="wares">
                    {FINISHES.filter((f) => f.slot === slot).map((f) => {
                      const stock = finishStock(f);
                      return (
                        <Row
                          key={f.id}
                          id={f.id}
                          name={f.name}
                          text={f.text}
                          stock={stock}
                          armed={armed === f.id}
                          onPress={() =>
                            press(f.id, f.name, stock, (g) =>
                              wear(buyFinish(g, f.id, passed), f.id),
                            )
                          }
                          onLook={(on) => setPreview(on ? f.id : null)}
                          tag={open?.flavour && <RarityMark rarity={f.rarity} />}
                        >
                          <span class="swatches" aria-hidden="true">
                            {f.colors.map((c) => (
                              <span
                                key={c}
                                style={{ background: `#${c.toString(16).padStart(6, '0')}` }}
                              />
                            ))}
                          </span>
                        </Row>
                      );
                    })}
                  </ul>
                </div>
              ))}
              <h2 class="shelf">The Ten</h2>
              <p class="muted">
                The guardian moths, one to an isle. You learn a face when you get there.
              </p>
              <ul class="rogues">
                {ISLES.map((isle) => {
                  const met = isle.level <= learner.level;
                  const gone = passed.includes(isle.level);
                  const g = isle.guardian;
                  return (
                    <li key={isle.level}>
                      <button
                        type="button"
                        class={`rogue ${met ? '' : 'rogue-unmet'}`}
                        data-nav
                        onClick={() =>
                          met
                            ? go({ name: 'almanac', entry: `guardian-${isle.level}` })
                            : deny(`Nobody has seen it yet. It waits at isle ${isle.level}.`)
                        }
                      >
                        <Portrait level={isle.level} rank={g.rank} met={met} left={gone} />
                        <span class="rogue-name">{met ? g.name : 'Not met yet'}</span>
                        <span class="muted">{met ? g.title : `Waits at isle ${isle.level}`}</span>
                        {met && (
                          <span class="rogue-state">{gone ? '✓ Gone home' : 'Still here'}</span>
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </>
          )}
        </div>
        <MoreBelow key={tab} />
      </section>
      <KeyHint />
      {got && <Bought got={got} onDone={() => setGot(null)} />}
      {card && (
        <Dialog title={card.title} class="results-card">
          <p>{card.text}</p>
          <button
            type="button"
            class="btn btn-primary"
            data-nav
            data-nav-first
            data-nav-back
            onClick={() => {
              audio.value?.ui('choose');
              updateProfile((now) => ({
                ...now,
                game: { ...now.game, tips: [...now.game.tips, card.id] },
              }));
              setCard(null);
            }}
          >
            Got it
          </button>
        </Dialog>
      )}
    </main>
  );
}
