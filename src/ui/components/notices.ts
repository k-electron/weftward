/** What has gone wrong and can be put away. Shown at the top, and closed from the pause menu. */
import { layoutNotice, pictureNotice } from '../../app/boot.ts';
import { storageNotice } from '../../app/storage.ts';
import { profile, updateProfile } from '../../app/store.ts';

export interface Notice {
  id: 'save' | 'layout' | 'picture' | 'refund';
  text: string;
  close: () => void;
}

export function notices(): Notice[] {
  const refund = profile.value?.game.refund;
  const all: (Notice | false)[] = [
    !!refund && {
      id: 'refund',
      text: `Some charms are no longer sold, so their ${refund} dust is back in your purse.`,
      close: () => updateProfile((p) => ({ ...p, game: { ...p.game, refund: 0 } })),
    },
    storageNotice.value !== null && {
      id: 'save',
      text: storageNotice.value,
      close: () => (storageNotice.value = null),
    },
    layoutNotice.value && {
      id: 'layout',
      text: 'Your keyboard may not be set out as QWERTY. Weftward goes by where a key sits, so put your fingers in the usual places and follow the screen.',
      close: () => (layoutNotice.value = false),
    },
    pictureNotice.value && {
      id: 'picture',
      text: 'The picture stopped working. You can play on, or reload to get it back.',
      close: () => (pictureNotice.value = false),
    },
  ];
  return all.filter((n) => n !== false);
}
