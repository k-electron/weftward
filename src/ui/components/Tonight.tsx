/** The reason to do one more: the charms in hand, and how long they stay. */
import { clock } from '../../app/clock.ts';
import type { Profile } from '../../app/profile.ts';
import { heldCharms } from '../../app/voyage.ts';
import { MAX_HELD } from '../../game/crossing.ts';

export function Tonight({ p }: { p: Profile }) {
  const held = heldCharms(p, clock.now()).length;
  if (!held) return null;
  return (
    <p class="tonight">
      Tonight's charms: <strong>{`${held} of ${MAX_HELD}`}</strong>. They stay until you stop for
      the day.
    </p>
  );
}
