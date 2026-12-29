import { audio } from '../../app/store.ts';

interface Props<T extends string> {
  tabs: readonly { id: T; label: string }[];
  now: T;
  onPick: (id: T) => void;
  label: string;
}

export function Tabs<T extends string>({ tabs, now, onPick, label }: Props<T>) {
  return (
    <nav class="tabs" aria-label={label}>
      {tabs.map((t) => (
        <button
          type="button"
          key={t.id}
          class="tab"
          data-nav
          {...(t.id === now ? { 'data-nav-first': true, 'aria-current': 'page' as const } : {})}
          onClick={() => {
            audio.value?.ui('choose');
            onPick(t.id);
          }}
        >
          {t.label}
        </button>
      ))}
    </nav>
  );
}
