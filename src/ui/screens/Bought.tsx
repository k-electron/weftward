/** The thing just bought, large in the middle of the screen, then settling back where it came from. */
import type { Charm } from '../../game/types.ts';

export type Got = { from: DOMRect | undefined } & (
  | { kind: 'charm'; charm: Charm }
  | { kind: 'piece'; id: string; name: string; url?: string }
);

export function Bought({ got, onDone }: { got: Got; onDone: () => void }) {
  const { from } = got;
  /** Where it settles, measured from the middle of the window. */
  const to = from && {
    '--to-x': `${Math.round(from.x + from.width / 2 - innerWidth / 2)}px`,
    '--to-y': `${Math.round(from.y + from.height / 2 - innerHeight / 2)}px`,
  };
  return (
    <div class="bought" aria-hidden="true" key={got.kind === 'charm' ? got.charm.id : got.id}>
      <div
        class="bought-thing"
        style={to}
        onAnimationEnd={(e) => e.target === e.currentTarget && onDone()}
      >
        {got.kind === 'charm' ? (
          <div class="bought-charm">
            <strong>{got.charm.name}</strong>
            <span>{got.charm.text}</span>
          </div>
        ) : (
          <>
            {got.url && <img src={got.url} alt="" />}
            <strong>{got.name}</strong>
          </>
        )}
        <em>Yours</em>
      </div>
    </div>
  );
}
