# Weftward: design

**Type the torn sky back together.** A single-player browser game, for a physical keyboard, that teaches touch typing. Phase 1 is the home row: `a s d f j k l ;` and space, ten levels.

## Three rules that settle arguments

1. **The teaching core is in charge.** `src/core` decides the text, the help, the judging and who moves on. It never reads anything from `src/game`.
2. **The economy never makes typing easier.** Dust, charms, town and finishes change spectacle, score and income. Nothing bought touches text, help, thresholds or progress.
3. **Nothing is ever taken away.** No lives, countdowns, timers, lost points or failed screens. A run that didn't show enough yet says "keep going". Speed is never mentioned before level 9.

## The world

The sky is cloth. The First Weavers wove it on the Great Loom, and they wove with words, because in the old tongue _text_ and _textile_ were one word. When people stopped watching what they wove, the moths came. They ate the names first, then the sky the names held up. Now the isles drift apart over bare warp threads.

You are a new **hand** aboard the **_Weftward_**, a loom-shuttle the size of a boat. A shuttle carries thread across a loom. Yours carries it across the sky. Type a line and you lay a thread. Lay enough and an isle comes home.

- **Homerow**, the last town: eight houses and a long common (space). It's the edge of the cloth, the selvage, that keeps the rest from unravelling. That's why you start here.
- **The Nine Strands**, one per key. F and J are the **Pins**, the two with a bump you can feel in the dark. D and K the Tall Pair, S and L the Ring-bound, A and ; the Small Hands, space the Common Thread. A strand is New, Settling, Solid or **Kept** (it held up on a later day).
- **Bobbin**, a brass spool-bird who has crewed every shuttle since the first. Dry, kind, brief. The advisor.
- **Moths**: nibblers, dusters, cocoons, lantern moths. They leave dust when a pull catches them. They don't hurt you. Missed ones fly off.
- **The Ten**: one named guardian moth per isle, a rogues' gallery in the shipyard. A guardian is tied to its isle by **knots**, and _the knots are the level's real test_. A knot comes loose the moment it is met and stays loose for that crossing. The guardian leaves only at the finish of a crossing that passes the isle (isle 10: when the phase is done, and then every isle still adrift comes home too), taking the moths still out, and their dust, with it. No charm loosens a knot.
- **Loose ends**: what travelled on unfinished. Tied off by isle 5 or isle 10.

### Stars and gates

Each isle can win back up to three stars, from typing alone. Your best counts, and replaying an isle can raise it.

- **One:** you moved on, even with loose ends.
- **Two:** every knot undone.
- **Three:** every knot undone, and one crossing there was very clean (`fine` in the level file).

Isle 5 (7 of 12) and isle 10 (16 of 27) open at a star **total** from the isles below. You choose where the stars come from, so a strong isle makes up for one that was only just enough. Stars can't stand in for the key checks at 5 and 10: every key still has to be solid there. Without that, a weak key hides behind strong ones.

Later phases go up to the Top Row, down to the Undertow, and out to capitals, numbers and code. Keep keys, rows and isles as data.

## The loop

**Homerow (map) -> crossing (a run of 5 to 10 lines, warm-up lines included; 6 at most on the first isle) -> results -> spend dust -> next crossing.** A crossing takes three to eight minutes. It ends at the fewest lines when the isle's asks already hold, the warm-up counted, and the thread at the top shows that.

**Time moves when you type.** The swarm advances one beat for each press. Stop to find a key and the sky holds its breath. No hurry, ever.

### Scoring a line: Thread x Tension

- Each letter or space with no miss: **+1 Thread**, this line only. A **clean** one (no help showing either) sends a needle at a moth.
- Each group typed with no miss: **+1 Tension**, from 1, **all crossing**. Nothing takes it down. A moved hand (G or H) stops its group adding.
- The **pull**: charms add their shares in turn, then Thread x Tension = **Weave**, under 1.5 s and skippable. It sweeps up moths, which leave **dust**.
- A clean group stitches into Tension, its note a step higher for each in a row. Timing never matters.
- A pull is as loud as the line's worth with Tension from 1. "New best!" goes by the number shown against any line before, at most twice a crossing (`game/pull.ts`).
- Marks (`shows_from.marks`) and best crossings count only the first N lines, N the fewest a crossing can take (warm-up aside for bests), so longer never pays more.
- The **reckoning** ends a crossing in under 2.5 s: a woven band per line, then the total. Any key skips to the results.

### Charms: a visit is a voyage

One pick of three a crossing, after `shows_from.charms` finished crossings, and never before the crossing's new keys have been shown. Kept until the learner rests, up to five; then swap or skip. Each card replays the last line with it.

Charms reward things worth practising, never speed, and none is offered where it would hardly pay (`needs`, `notOn`). **Clean** means right first time with no help, and a miss never pays. No charm needs a spotless line. Balance (`game/balance.test.ts`): no one charm usually best, pairs worth finding, a strong five about 20 to 40 times a charmless crossing. Dust unlocks more.

### Spending dust, at Homerow

- **Charmwright:** unlock charms into the draft.
- **Town:** raise buildings. They appear on the isle in 3D, each with a bit of lore. A few carry economy perks (a reroll, a fourth card).
- **Shipyard:** sails, hulls and threads in natural-dye colours.

### One new idea at a time

A newcomer meets at most one new idea a crossing, its results included, and the screen answers one question: what am I getting better at, and what's left on this isle? Ideas arrive in this order: typing and Weave, then knots, on the first crossing; Thread and Tension in the second; charms after two finished crossings; the Pattern Book, with its page about the keys, after three (`book_after`); marks at isle 4; stars when the first star gate is next. Dust and the Market wait for an isle to come home. A card that would be a second idea waits for the next quiet moment (the Pattern Book's doesn't: it would never come to a quick learner), and neither a second card nor a charm pick comes one line after a card. Stars and the Pattern Book stay unseen until their card has come, except that a shut star gate always says why. Bobbin speaks from isle 2 (sooner to a learner who is stuck), the story starts at isle 3, the Pattern Book gains its other pages at isle 5, and charm lore and rarity come at isle 7. The long practice total shows only once it is what stands before the end: the check passed, or the last isle next. These numbers live in the level file, never in code.

- **One picture of progress**, the same in a crossing, on results and in Homerow: the nine keys as the home row, each filling as it is learned, green when solid, with a lantern once it has held after a rest and a gold edge while the isle asks for it. An open hand marks a key whose help is up, so its letters don't count. What an isle asks besides its keys is one plain line each under the row, all of them, done or not. No other count of keys sits beside it.
- **One truth for a key** (`content/keytruth.ts`): its state, its one figure (right of its latest tries) and its words. No screen praises and faults one key, or gives it two figures. A solid key under the bar is "dipped": still green, with a small dot, and said calmly. One function (`byWeakness`) orders weak keys everywhere.
- **Results show what was learned:** the headline, the nine keys, the isle's asks, one line of what got better in numbers (like against like only; a fall isn't pointed at), one piece of advice, tonight's charms and Next. Stars won, a shut gate, a new page and a thing dust can newly buy share one short line. The score and the rest are behind More. A new idea is a note below the way on, never a pop-up over the result.
- The headline says what was won or done ("You freed Pinfold", "F and J are solid"), never "keep going", and never sounds like failing.

### Everything works from the home row

`F` goes left, `J` goes right, `Space` chooses, in every menu. Arrows, Enter, Esc and the mouse work too. Choosing a charm must never take the hands off home.

## Look

A tapestry night sky. Bare warp threads where the sky is missing, woven cloth where it's mended. The first thing you'd show a friend: **the pull weaves a visible band of sky, thread by thread, right behind the words you just typed.**

Natural dyes, not neon:

| Token     | Hex       | Use                               |
| --------- | --------- | --------------------------------- |
| indigo    | `#141c33` | night, page background            |
| woad      | `#3d6a8f` | woven sky, secondary              |
| linen     | `#efe6d2` | text, bare thread                 |
| weld      | `#e6b549` | focus, the current letter, dust   |
| madder    | `#c2492f` | misses, danger red used sparingly |
| verdigris | `#5a9c86` | solid, clean, success             |
| walnut    | `#2a2320` | panels on cloth                   |

Fonts: **Grenze Gotisch** for big titles only, **Atkinson Hyperlegible Next** for interface, **Atkinson Hyperlegible Mono** for everything typed. Never signal with colour alone.

The typing line is DOM text, centred in the lower half, large, still. The canvas behind is PixiJS v8 with `@pixi/3d`: WebGPU first, WebGL as fallback. Nothing may move behind the letters strongly enough to pull the eye off them.

## Teaching rules worth knowing by heart

- The cursor waits on a wrong key. No backspace.
- One slip costs one miss, however long the flurry after it. The reading with the fewest slips wins.
- A key is solid once 17 of its latest 20 unhelped first tries are right, and loses that only at 11. Between the two it is still solid and in need of a touch-up.
- Kept means it passed that bar again from the first tries of a later sitting.
- A letter typed with help showing counts neither way.
- The first lines of a visit show no help, so memory is what's measured. They use keys already learned; new keys come after them. A stuck learner is rescued: after `rescue.misses` misses on a letter, or `rescue.wait` seconds with nothing right, help shows for that letter only. A miss stays a miss; a letter helped by waiting alone counts neither way. Isle 10's check never rescues.
- 300 clean presses a key, over at least three sittings, finish the phase.
- Whether help shows depends on the key, not the isle. It keeps to one place, fades gently and never flashes.
- We can't see fingers. Teach the right one, then trust the learner. Never claim otherwise.
- Two failed runs change what gets practised. A third usually lets the learner move on with what's left.

A **sitting** ends after four hours without a press.

## Code map

| Folder        | Owns                                                               | May import                        |
| ------------- | ------------------------------------------------------------------ | --------------------------------- |
| `src/core`    | Teaching. Pure TypeScript, no DOM, no `Date.now`, no `Math.random` | itself                            |
| `src/game`    | Loom, charms, moths, shop. Pure                                    | `core/types`                      |
| `src/content` | Words: lore, almanac, advisor lines                                | types                             |
| `src/render`  | Pixi scenes. Listens to `GameEvent`s                               | `game/types`, `core/types`        |
| `src/audio`   | Web Audio synth. Listens to `GameEvent`s                           | same                              |
| `src/ui`      | Preact screens                                                     | everything but `render` internals |
| `src/app`     | Profile, saving, the controller that wires it all                  | everything                        |
