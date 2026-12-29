# Weftward

**Type the torn sky back together.** A browser game that teaches touch typing, for anyone with a real keyboard.

**Play it in Chrome: https://weftward.onrender.com**

The sky is cloth, woven with words. Moths ate the names first, then the sky. You crew the _Weftward_, a loom-shuttle the size of a boat, and every line you type lays a thread.

Phase 1 covers the home row: `A S D F J K L ;` and space, across ten isles. All ten can be played. It has been tested by scripts, not yet by real learners.

## What makes it different

- **No lives, timers or lost points.** Time moves only when you type.
- **It adapts.** Every line is written fresh, leaning on the keys you miss.
- **Nothing you buy makes typing easier.** Charms, town and sails change the spectacle, never the test.
- **It shows you where you're weak:** which keys, which mix-ups, which moves, and what to do next.

## Run it

Needs Node 22+ and pnpm.

```bash
pnpm install
```

```bash
pnpm dev
```

`pnpm ci:local` runs everything, browser tests included. `pnpm levels:preview 3` prints what level 3 would ask of a learner.

## Built with

TypeScript, PixiJS 8 and PixiJS 3D (WebGPU, with WebGL as fallback), Preact, Vite, Vitest, Playwright and Biome. All art and sound is made in code. MIT licensed.

See [docs/DESIGN.md](docs/DESIGN.md) for the design.
