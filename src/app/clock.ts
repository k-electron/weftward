/** Wall-clock time for the learner record. Tests move `offset` to start a new sitting. */
let offset = 0;

export const clock = {
  now: (): number => Date.now() + offset,
  get offset(): number {
    return offset;
  },
  set offset(ms: number) {
    offset = ms;
  },
};
