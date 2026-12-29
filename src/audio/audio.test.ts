import { describe, expect, it } from 'vitest';
import type { Settings } from '../app/profile.ts';
import { createAudio } from './audio.ts';

const settings: Settings = {
  master: 1,
  music: 1,
  sfx: 1,
  shake: 0,
  reduceMotion: false,
  reduceFlash: false,
  textSize: 1,
  highContrast: false,
  quality: 'auto',
};

describe('a machine without Web Audio', () => {
  it('plays on in silence, and so does one whose audio device fails', () => {
    const broken = () => {
      throw new Error('no device');
    };
    for (const audio of [createAudio(settings), createAudio(settings, broken)]) {
      expect(() => {
        audio.unlock();
        audio.music('crossing');
        audio.beat(8);
        audio.handle([{ type: 'stitch', key: 'f', index: 0, thread: 1 }], { missSound: true });
        audio.ui('move');
        audio.configure(settings);
        audio.destroy();
        audio.unlock();
      }).not.toThrow();
    }
  });
});
