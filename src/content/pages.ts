/** The backstory, as pages found in order, spread over the phase. */
import type { LearnerRecord } from '../core/types.ts';
import { ISLES } from './isles.ts';

export interface Page {
  id: string;
  title: string;
  text: string;
  /** Held back until Phase 1 is done. */
  last?: boolean;
}

export const PAGES: readonly Page[] = [
  {
    id: 'page-one-word',
    title: "From a weaver's first lesson book",
    text: 'Lesson one. In the old tongue there is one word for a story and for a piece of cloth. We say text. We say textile. Our grandmothers heard no difference, and neither should you. A tale is spun. A plot has threads. If you lose the thread, something comes undone. Copy this out, child. Then copy it again, looking at your work this time and not at the window.',
  },
  {
    id: 'page-great-loom',
    title: 'On the Great Loom',
    text: 'Before there was a sky there was a frame, very wide, strung with bare threads. The First Weavers sat along it and spoke, and what they spoke they wove. They said blue and there was blue. They said Harbour, Orchard, Hill, and each name pulled tight like a knot. A name holds its isle in place. Untie the name and the land begins to wander. This has been tried once, by accident, with a shed.',
  },
  {
    id: 'page-selvage',
    title: 'Why the edge comes first',
    text: 'Every cloth has an edge where the thread turns back. Weavers call it the selvage. Nobody hangs a selvage on the wall. But cut it off and the rest unravels, one row at a time, while you watch. So the Weavers tied the edge of the sky with nine good strands and built a town on it. Eight houses and a long common. They called it Homerow, being practical people.',
  },
  {
    id: 'page-copy-book',
    title: "Pell's copy book",
    text: 'Mistress Maudry made me unpick the whole morning. She says I was not watching. I was watching! I was watching a heron. She says the cloth can tell. She says a thread laid without looking is only lying on top, and the first wind will have it. I think this is very strict for one heron. I have to do the row again, saying each word as I mean it. It takes ages. It does look better, which is annoying.',
  },
  {
    id: 'page-spool-bird',
    title: "Note from Maudry's workbench",
    text: 'I have made a bird out of a brass spool, two thimbles and the spring from a clock that would not go. It winds thread well. It counts better than I do. I meant it to say Well Done, but the spring is a dry sort of spring, and what comes out is Hm, Not Bad. I have decided to leave it. When Bobbin says not bad, you can believe it, which is more use to a learner than cheering.',
  },
  {
    id: 'page-busy-years',
    title: 'The busy years',
    text: 'There was so much to weave that we began to weave while doing other things. My cousin wove three fields while arguing about a goat. We said the names, but our minds were somewhere else, and the words came out thin. Nobody minded. From below, a careless sky looks much like a careful one. We gave each other small medals for how much we had done.',
  },
  {
    id: 'page-first-moths',
    title: 'A slip pinned to the loom frame',
    text: 'Saw a moth this morning on the north side. Small, soft, the colour of porridge. It was nibbling a patch of evening that I believe was one of mine. Told the others. Old Aldous says there have always been a few, and we will see to it after the Midsummer fair. There were two more at noon. One of them looked at me for a long moment, as if it expected me to say something.',
  },
  {
    id: 'page-register',
    title: 'The register of isles',
    text: 'Item, the isle of the plum trees, name not recalled. Item, the isle with the good well, name not recalled. Item, a third isle, what was on it not recalled either. I have kept this register forty years and I never had to write that before. The moths take the names first. You would think a name was a light meal. Then the sky that the name was holding goes slack, and off the land drifts, taking its washing with it. The stars over it go next.',
  },
  {
    id: 'page-moth-war',
    title: 'The war on moths',
    text: 'We tried lamps to draw them off. We tried smoke, camphor, lavender bags and a net of remarkable size. Aldous made a speech at them. The moths waited politely until we had finished and carried on. Worse, we now spent every day watching moths, and no one at all was watching the cloth. By autumn there were gaps wide enough to lose a cart through. We lost a cart through one. The horse, I am glad to say, had views and stayed behind.',
  },
  {
    id: 'page-weftward',
    title: "The shipwright's account",
    text: 'Maudry wants a shuttle. A shuttle carries thread from one side of a loom to the other, and fits in your hand. She wants one that carries thread from one isle to the next, and fits a crew. I said it would be a boat. She said call it what you like, so long as it goes where the gaps are. Hull of pear wood, sail of undyed linen, one brass perch for the bird. Her name is Weftward. Paid in cheese.',
  },
  {
    id: 'page-turn',
    title: "Maudry's note, written by lamplight",
    text: 'I held one tonight and really looked. It does not eat tight cloth. It cannot. It takes only the thread that nobody was holding, the stuff that would have blown away by spring. And the dust on its wings is that same thread, ground fine and kept dry. All this time we have been swatting at the only ones paying attention. A moth is not tearing the sky. A moth is taking in the washing before the rain.',
  },
  {
    id: 'page-the-ten',
    title: 'The Ten',
    text: 'The ten oldest moths did something none of us asked. Each took a loose name in its care, flew to the isle it belonged to and knotted itself there, so the land could not drift out of reach. They will not let go for a swat or a speech. I watched Aldous try both. A guardian lets go when you show it, more than once, that you can hold what it is holding. Then it hands the thing back, with a star or three, and looks relieved.',
  },
  {
    id: 'page-pell-returns',
    title: "A later page from Pell's book",
    text: 'I am fifty-one and I have started again from the edge. Two strands, F and J, over and over, like a child. My hands remember all the old wrong ways and offer them to me. A little each day works better than a great heap on Sundays. I keep my eyes on the cloth. Yesterday I wove a whole row and meant every word of it. A moth came, looked it over, and left it alone. I nearly cried.',
  },
  {
    id: 'page-wait-for-a-hand',
    title: 'What Maudry said on the jetty',
    text: '"I am going up," said Maudry. "The high rows are loosening and someone should look." "Then I will come," said Bobbin. "You will stay with the ship. Wait for a hand." "Which hand? A big one? One with a certificate?" She thought about it while doing up her coat. "Any that will watch what it does," she said. "It need not be good yet. Mine were not." Then she went up the mast thread, and did not look down.',
  },
  {
    id: 'page-bobbin-tally',
    title: "Bobbin's tally, scratched inside the hatch",
    text: 'Visitors to the ship since Maudry went up. One man after the cheese. One woman who wanted the sail for curtains. Several brisk people who laid a great deal of thread and watched none of it. I have told all of them I am waiting for a hand. That is not quite honest. I have been waiting for Maudry. I leave her cushion by the tiller. I do not think she is coming back to sit on it.',
  },
  {
    id: 'page-look-up',
    title: 'A new page, in fresh ink',
    last: true,
    text: 'Hush has gone. The first of the moths was the last to let go, and it gave back the first name it ever kept. The edge holds. I am Bobbin, the brass bird on your ship. Maudry made me, had this ship built, and went up to mend the high rows. Wait for a hand, she said. You typed all nine home keys with nothing on the screen to help. The other rows are still up there, under sky nobody has said aloud in years. So, I hope, is Maudry. Bring her cushion.',
  },
];

/** The one that ends Phase 1. */
export const LAST_PAGE = PAGES.find((p) => p.last) as Page;

/**
 * How many pages a learner may have by now: one when the story opens, more for isles mended, keys
 * kept and the check, and a slow trickle for time at the loom. A crossing turns up one at most.
 */
function pagesDue(record: LearnerRecord, crossings: number): number {
  const mended = record.passed.filter((level) => level < ISLES.length).length;
  const kept = Object.values(record.keys).filter((key) => key.kept).length;
  return (
    1 +
    Math.floor(mended / 2) +
    Math.floor(kept / 3) +
    (record.checkPassed ? 2 : 0) +
    Math.floor(crossings / 4)
  );
}

/** The page this crossing turns up, if one is due. `crossings` counts it. */
export function turnsUp(
  found: readonly string[],
  record: LearnerRecord,
  crossings: number,
): Page | null {
  const page = nextPage(found, record.phaseDone);
  const held = PAGES.filter((p) => !p.last && found.includes(p.id)).length;
  return page && (page.last || held < pagesDue(record, crossings)) ? page : null;
}

/** The page the next crossing turns up, or null when there's nothing to find yet. */
export function nextPage(found: readonly string[], phaseDone: boolean): Page | null {
  const page = PAGES.find((p) => !found.includes(p.id));
  if (!page || (page.last && !phaseDone)) return null;
  return page;
}
