/** What has gone wrong and can be put away. Shown at the top, and closed from the pause menu. */
import { layoutNotice, pictureNotice } from '../../app/boot.ts';
import { storageNotice } from '../../app/storage.ts';

export interface Notice {
  id: 'save' | 'layout' | 'picture';
  text: string;
  close: () => void;
}

export function notices(): Notice[] {
  const all: (Notice | false)[] = [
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
