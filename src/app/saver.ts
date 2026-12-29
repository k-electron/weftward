/** Writes the newest document, one write at a time. Anything saved meanwhile replaces the queue. */
export function makeSaver<T>(write: (doc: T) => Promise<void>, onError: (e: unknown) => void) {
  let next: { doc: T } | null = null;
  let running: Promise<void> | null = null;

  async function drain(): Promise<void> {
    while (next) {
      const { doc } = next;
      next = null;
      try {
        await write(doc);
      } catch (e) {
        onError(e);
      }
    }
    running = null;
  }

  return {
    save(doc: T): void {
      next = { doc };
      // A microtask later, so several changes made together become one write.
      running ??= Promise.resolve().then(drain);
    },
    /** Resolves when everything asked for so far has been written. */
    flush(): Promise<void> {
      return running ?? Promise.resolve();
    },
    drop(): void {
      next = null;
    },
  };
}
