/** A guardian's real picture. The drawn mark holds its place until it is ready, or for good. */
import { useEffect, useState } from 'preact/hooks';
import { session } from '../../app/crossing.ts';
import { stage } from '../../app/store.ts';
import { MothMark } from './MothMark.tsx';

const drawn = new Map<number, string>();

interface Props {
  level: number;
  rank: number;
  /** Unmet ones are a dark shape. */
  met: boolean;
  left: boolean;
}

export function Portrait({ level, rank, met, left }: Props) {
  // Only to draw again once the picture is in.
  const [, setArrived] = useState(0);
  const canvas = stage.value;
  useEffect(() => {
    // Never drawn in the middle of a crossing: the almanac can be opened from one.
    if (drawn.has(level) || session.peek()) return;
    let here = true;
    void canvas?.portrait?.(level).then((url) => {
      if (!url) return;
      drawn.set(level, url);
      if (here) setArrived(level);
    });
    return () => {
      here = false;
    };
  }, [canvas, level]);
  const picture = drawn.get(level);
  return (
    <span class={met ? 'portrait' : 'portrait unmet'}>
      {picture ? <img src={picture} alt="" /> : <MothMark rank={rank} met={met} left={left} />}
    </span>
  );
}
