# Weftward

A browser game that teaches touch typing. Read `docs/DESIGN.md` first. Its three rules at the top settle arguments.

## What the owner wants, every time

- **Truth over comfort, and brevity.** Say what's broken or untested.
- **Teaching beats game.** The economy may never make typing easier or let anyone skip practice. `src/core` never imports from `src/game` (a test guards this).
- **Keep it simple for people who've never played a roguelike or deckbuilder.** A new mechanic needs an almanac entry and a one-time tutorial card, or it doesn't ship.
- **Fight context rot.** Hand implementation and code reading to subagents (Sonnet, high effort), each owning its own paths. Load code with `rg`, `ast-grep`, `jq`, `yq` and the TypeScript language server, not whole files.
- **Use the installed gamedev skills** (`game-loop` at Overdrive, `web-game-playtest`, `pixijs-rendering`, `game-feel`...). They come from the cloud environment's setup script, not this repo. Web engines only. `@pixi/3d` ships its own skill in `node_modules/@pixi/3d/skills`: read it before 3D work.
- **Commits** are authored by `k-electron <7101641+k-electron@users.noreply.github.com>`. Push often.
- **Keep GitHub and Render load low.** Test locally with `pnpm ci:local`. Browser tests never run on GitHub. Batch pushes that would trigger a Render build.
- **Pragmatic tests.** Behaviour that would hurt if it broke. No snapshots, no change detectors.

## Easy to get wrong

- Levels are data: `src/core/config/phase1.yaml`. No code may name a level number. After editing it run `pnpm levels:check` and `pnpm levels:simulate`.
- The curriculum comes from the owner's four private artifacts. Never copy their text into this public repo. The level file is the one exception, and the owner is happy for it to be public:
  [research](https://claude.ai/artifact/76BRrWg7z5Du9FufBeiHm9), [Phase 1](https://claude.ai/artifact/V6dJjYNYXfsG9THjU7NGm8), [scoring](https://claude.ai/artifact/FeP6KGewPHHV929vq1BSAG), [level system](https://claude.ai/artifact/76wokxQLGHmpTSkFnGybMk).
- Use the official `@pixi/3d`, not the abandoned `pixi3d`.
- Keys are matched by position (`event.code`), not by character.
- Never claim the game can see fingers. Never mention speed before level 9.
- Everything must be playable from F, J and Space.
- Chrome is the only target browser. Don't test or work around any other.
- Accessibility is not a goal. Keep what's there, but don't spend time testing or extending it.
