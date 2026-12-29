# Weftward

A browser game that teaches touch typing. Read `docs/DESIGN.md` first. Its three rules at the top settle arguments.

## What the owner wants, every time

- **Truth over comfort, and brevity.** Say what's broken or untested.
- **Teaching beats game**, and it stays simple for people who've never played a roguelike or deckbuilder. A new mechanic needs an almanac entry and a one-time tutorial card, or it doesn't ship.
- **Fight context rot.** Hand implementation and code reading to subagents (Sonnet, high effort), each owning its own paths. Read with `rg`, `ast-grep`, `jq`, `yq` and the TypeScript language server, not whole files.
- **Use the installed gamedev skills** (`game-loop` at Overdrive, `web-game-playtest`, `pixijs-rendering`, `game-feel`...), and `node_modules/@pixi/3d/skills` before 3D work.
- **Commits** are authored by `k-electron <7101641+k-electron@users.noreply.github.com>`. Push often, but batch pushes that would trigger a Render build. Test locally with `pnpm ci:local`; browser tests never run on GitHub.
- **Pragmatic tests.** Behaviour that would hurt if it broke. No snapshots, no change detectors.
- **Chrome only. Accessibility isn't a focus:** keep what's there, don't extend it.

## Easy to get wrong

- Levels are data: `src/core/config/phase1.yaml`. No code may name a level number. After editing it run `pnpm levels:check` and `pnpm levels:simulate`.
- The curriculum comes from the owner's private artifacts: [research](https://claude.ai/artifact/76BRrWg7z5Du9FufBeiHm9), [Phase 1](https://claude.ai/artifact/V6dJjYNYXfsG9THjU7NGm8), [scoring](https://claude.ai/artifact/FeP6KGewPHHV929vq1BSAG), [level system](https://claude.ai/artifact/76wokxQLGHmpTSkFnGybMk). Never copy their text into this public repo; only the level file may be public.
- Keys are matched by position (`event.code`), not by character. Everything must be playable from F, J and Space.
- Never claim the game can see fingers. Never mention speed before level 9.
