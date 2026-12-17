# Focus Code rebuild — testing record (2026-12-18 PKT)

Upstream: anomalyco/opencode @ 3c864f8b (dev). Bun 1.4.4, Node v24.22.1.
`bun install`: 986 packages, 233s, 3 postinstalls blocked by bun trust.

## New tests (packages/core/test/skill/router.test.ts) — 8 pass, 0 fail
- shortlist ranks cv-generator first for "make a CV for a cybersecurity job
  application", drops zero-overlap skills; empty for "hi".
- decide() with stubbed fetch: winner p=0.996 picked; "none" p=0.991 injects
  nothing; p=0.3 below 0.5 threshold injects nothing; no API key graceful.
- capCatalog: 2,000 synthetic skills capped to <100 listed, omitted counted,
  estimated tokens <= ~2,100 (budget 2,000); small catalogs untouched.
  (Old behaviour: all 2,000 listed ≈ 146k tokens live on Habib's PC.)

## Existing tests
- `bun test test/skill/instructions.test.ts test/skill.test.ts` (core): 23 pass.
- `bun test test/skill/` (core): 15 pass.
- `bun test test/config/discovery.test.ts test/config/skill.test.ts`: 16 pass.

## Typecheck
- packages/core: clean (2,259 files). packages/cli: clean (2,334 files).
  packages/server: clean (1,780 files).

## Build + smoke
- `bun run src/index.ts --version` -> `opencode vlocal`; --help renders.
- `bun run script/build.ts --single --skip-web-ui --skip-install --skip-ripgrep`
  (packages/cli): built dist/cli-linux-x64/bin/opencode, 254M,
  `--version` -> `opencode v0.0.0-dev-202612172046`.
- Without --skip-ripgrep the build fails in this sandbox extracting ripgrep
  tarball (uid ownership not permitted) — environment issue, not code.
- Live decider call not repeated here (no key used from storage); stubbed in
  tests. Real API verified earlier 2026-12-18: cv-generator p=0.996, "hi" ->
  none p=0.991, $0, ~0.64s.
