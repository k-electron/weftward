/** Caps how many sounds ring at once. The least important, oldest one gives way. */
export interface Voice {
  start: number;
  end: number;
  /** Higher survives longer. */
  priority: number;
  /** Fade out from `at` and free the nodes. */
  stop(at: number): void;
}

export interface VoiceLimiter {
  /** False = no room: everything ringing matters more than this one. */
  admit(voice: Voice, now: number): boolean;
  release(voice: Voice): void;
  stopAll(at: number): void;
  readonly size: number;
}

export function createVoiceLimiter(max: number): VoiceLimiter {
  const live = new Set<Voice>();
  return {
    admit(voice, now) {
      for (const v of live) if (v.end <= now) live.delete(v);
      if (live.size >= max) {
        let victim: Voice | undefined;
        for (const v of live) {
          if (
            !victim ||
            v.priority < victim.priority ||
            (v.priority === victim.priority && v.start < victim.start)
          ) {
            victim = v;
          }
        }
        if (!victim || victim.priority > voice.priority) return false;
        live.delete(victim);
        victim.stop(now);
      }
      live.add(voice);
      return true;
    },
    release(voice) {
      live.delete(voice);
    },
    stopAll(at) {
      for (const v of live) v.stop(at);
      live.clear();
    },
    get size() {
      return live.size;
    },
  };
}
