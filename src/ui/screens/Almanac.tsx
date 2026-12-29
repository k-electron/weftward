/** The handbook, and the pages of the story found so far. */
import { useEffect, useRef, useState } from 'preact/hooks';
import { audio, go, profile, screen, updateProfile } from '../../app/store.ts';
import { almanac, type Block, type Entry, SECTIONS } from '../../content/almanac.ts';
import { homeIsles, isleFor } from '../../content/isles.ts';
import { LAST_PAGE, PAGES } from '../../content/pages.ts';
import { PHASE } from '../book/phase.ts';
import { HomeKeys } from '../components/HomeKeys.tsx';
import { MoreBelow } from '../components/MoreBelow.tsx';
import { Portrait } from '../components/Portrait.tsx';
import { ReadingPage } from '../components/ReadingPage.tsx';
import { useQuietScene } from '../components/useScene.ts';
import { useScreenFocus } from '../components/useScreenFocus.ts';
import '../styles/screens.css';

const STORY = 'Story pages';

const wordsOf = (e: Entry): string =>
  [
    e.title,
    ...e.body.flatMap((b) =>
      b.type === 'paragraph'
        ? [b.text]
        : b.type === 'list'
          ? b.items
          : b.type === 'table'
            ? [...b.head, ...b.rows.flat()]
            : [b.caption],
    ),
  ]
    .join(' ')
    .toLowerCase();

/** Found pages read like any other entry. */
const storyEntries = (found: readonly string[]): Entry[] =>
  PAGES.filter((p) => found.includes(p.id)).map((p) => ({
    id: p.id,
    section: 'The world',
    title: p.title,
    body: [{ type: 'paragraph', text: p.text }],
    seeAlso: [],
  }));

function Body({ block }: { block: Block }) {
  if (block.type === 'paragraph') return <p>{block.text}</p>;
  if (block.type === 'list')
    return (
      <ul>
        {block.items.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    );
  if (block.type === 'keys')
    return (
      <figure class="entry-keys">
        <HomeKeys lit={block.keys} />
        <figcaption class="muted">{block.caption}</figcaption>
      </figure>
    );
  return (
    <table class="data">
      <thead>
        <tr>
          {block.head.map((h) => (
            <th key={h} scope="col">
              {h}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {block.rows.map((row) => (
          <tr key={row.join('|')}>
            {row.map((cell, i) => (
              <td key={`${head(block, i)}-${cell}`}>{cell}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

const head = (block: Extract<Block, { type: 'table' }>, i: number) => block.head[i] ?? i;

export function Almanac({ entry: asked, onClose }: { entry?: string; onClose?: () => void }) {
  const found = profile.value?.game.pages ?? [];
  const level = profile.value?.learner.level ?? 1;
  const story = storyEntries(found);
  // Guardians stay out of the book until their isle is reached.
  const book = almanac(PHASE, level).filter((e) => (e.fromLevel ?? 1) <= level);
  const all = [...book, ...story];
  const first =
    all.find((e) => e.id === asked) ??
    all.find((e) => e.id === 'start-minute') ??
    (all[0] as Entry);

  const sectionOf = (e: Entry): string => (story.some((s) => s.id === e.id) ? STORY : e.section);

  const [openId, setOpenId] = useState(first.id);
  const [section, setSection] = useState<string>(sectionOf(first));
  const [query, setQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const search = useRef<HTMLInputElement>(null);
  const article = useRef<HTMLElement>(null);
  const list = useRef<HTMLElement>(null);
  // Opened over a crossing, its sky and music carry on behind.
  useQuietScene(!onClose);
  useScreenFocus();

  const open = all.find((e) => e.id === openId) ?? first;
  const moth = isleFor(Number(open.id.replace(/^guardian-/, '')));
  // Not over a crossing, which would be left behind.
  const rewatch = open.id === LAST_PAGE.id && !onClose && profile.value?.learner.phaseDone;
  const watchAgain = () => {
    audio.value?.ui('choose');
    // Coming back should find this page still open.
    screen.value = { name: 'almanac', entry: open.id };
    go({ name: 'finale', again: true });
  };

  useEffect(() => {
    article.current?.scrollTo({ top: 0 });
    const p = profile.value;
    if (p && !p.game.read.includes(openId))
      updateProfile((now) => ({
        ...now,
        game: { ...now.game, read: [...now.game.read, openId] },
      }));
  }, [openId]);

  const show = (id: string) => {
    const next = all.find((e) => e.id === id);
    if (!next) return;
    audio.value?.ui('page');
    setOpenId(id);
    setSection(sectionOf(next));
    setQuery('');
  };

  const words = query.trim().toLowerCase();
  const hits = words ? all.filter((e) => wordsOf(e).includes(words)) : [];
  const inSection = (name: string) =>
    name === STORY ? story : book.filter((e) => e.section === name);

  const link = (e: Entry) => (
    <li key={e.id}>
      <button
        type="button"
        class="toc-entry"
        data-nav
        {...(e.id === open.id ? { 'data-nav-first': true } : {})}
        aria-current={e.id === open.id ? 'page' : undefined}
        onClick={() => show(e.id)}
      >
        {e.title}
      </button>
    </li>
  );

  const toResults = () => {
    setSearching(false);
    requestAnimationFrame(() =>
      list.current?.querySelector<HTMLElement>('.toc-entry, .toc-section')?.focus(),
    );
  };

  return (
    <ReadingPage title="Rule book" class="almanac" {...(onClose ? { onBack: onClose } : {})}>
      <div class="almanac-grid">
        <nav class="panel toc" aria-label="Contents" ref={list}>
          {searching ? (
            <input
              ref={search}
              class="field"
              type="search"
              aria-label="Search the rule book"
              placeholder="Type a word, then Enter"
              value={query}
              onInput={(e) => setQuery(e.currentTarget.value)}
              onKeyDown={(e) => {
                if (e.key !== 'Enter' && e.key !== 'Escape') return;
                e.preventDefault();
                e.stopPropagation();
                if (e.key === 'Escape') setQuery('');
                toResults();
              }}
            />
          ) : (
            <button
              type="button"
              class="btn"
              data-nav
              onClick={() => {
                setSearching(true);
                setQuery('');
                requestAnimationFrame(() => search.current?.focus());
              }}
            >
              Search
            </button>
          )}
          <div class="toc-list scroll">
            {words ? (
              <>
                <p class="muted" role="status">
                  {hits.length
                    ? `${hits.length} found for “${query.trim()}”`
                    : `Nothing found for “${query.trim()}”. Try a shorter word.`}
                </p>
                <ul>{hits.map(link)}</ul>
                {!searching && (
                  <button type="button" class="btn" data-nav onClick={() => setQuery('')}>
                    Show all sections
                  </button>
                )}
              </>
            ) : (
              <ul>
                {[...SECTIONS, STORY].map((name) => (
                  <li key={name}>
                    <button
                      type="button"
                      class="toc-section"
                      data-nav
                      aria-expanded={section === name}
                      onClick={() => setSection(section === name ? '' : name)}
                    >
                      <span aria-hidden="true">{section === name ? '▾' : '▸'}</span> {name}
                      {name === STORY && (
                        <span class="muted">
                          {' '}
                          {story.length} of {PAGES.length}
                        </span>
                      )}
                    </button>
                    {section === name && (
                      <ul>
                        {inSection(name).map(link)}
                        {name === STORY && story.length === 0 && (
                          <li class="muted toc-empty">
                            No pages yet. They turn up as you mend the sky.
                          </li>
                        )}
                      </ul>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </nav>
        <div class="entry-column">
          <article class="panel entry" ref={article}>
            <p class="eyebrow">{sectionOf(open)}</p>
            <h2 class="heading">{open.title}</h2>
            {moth && (
              <Portrait
                key={moth.level}
                level={moth.level}
                rank={moth.guardian.rank}
                met
                left={profile.value ? homeIsles(profile.value.learner).includes(moth.level) : false}
              />
            )}
            {open.body.map((block, i) => (
              <Body key={`${open.id}-${i}`} block={block} />
            ))}
            {rewatch && (
              <p>
                <button type="button" class="btn" data-nav onClick={watchAgain}>
                  Watch the sky mend again
                </button>
              </p>
            )}
            {open.seeAlso.length > 0 && (
              <div class="see-also">
                <h3>See also</h3>
                <div class="row">
                  {open.seeAlso.map((id) => {
                    const other = book.find((e) => e.id === id);
                    return (
                      other && (
                        <button
                          type="button"
                          key={id}
                          class="btn"
                          data-nav
                          onClick={() => show(id)}
                        >
                          {other.title}
                        </button>
                      )
                    );
                  })}
                </div>
              </div>
            )}
          </article>
          <MoreBelow />
        </div>
      </div>
    </ReadingPage>
  );
}
