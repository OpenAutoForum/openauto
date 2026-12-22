# Widget browser tests

Run from the repository root:

```bash
pnpm --filter @openautoforum/server exec playwright install chromium webkit
pnpm --filter @openautoforum/server test:browser
```

These tests are not part of `pnpm test` (Vitest excludes `tests/browser`).

The suite builds the production widget bundles, then starts Vite on port 5186 and renders the real widget components
inside fixture hosts with deterministic, fictional data. No MCP credentials or ChatGPT session are needed.

- Fixture brand data comes from the neutral test pack (`src/test-support/test-pack.ts`) through `toBrowserConfig`; see
  `test-brand.ts`. Brand-dependent behaviour is driven only by generic config fields (`notices`, `inventorySnapshot`,
  `theme`, `market`).
- `scheduler-production.spec.ts` loads the emitted booking HTML, JavaScript and CSS inside the MCP Apps fixture host.
  It catches server-only imports and missing Node globals that Vite's development transforms can hide.
- Layout checks run in both Chromium and WebKit. They do not replace verification inside a real host.

For manual inspection, run from `packages/server` and open the printed URL:

```bash
pnpm exec vite tests/browser --config vite.config.ts --host 127.0.0.1 --port 5186 --strictPort
```
