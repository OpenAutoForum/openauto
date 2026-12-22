# @openautoforum/server

## 0.2.0

### Minor Changes

- 1db530b: Upgrade to MCP SDK v2 and serve protocol 2026-07-28 alongside 2025-era clients on `/mcp`.

  Migration notes for embedders:

  - `@openautoforum/server` APIs that expose MCP types now use the SDK v2 types (`@modelcontextprotocol/server` / `@modelcontextprotocol/client`) instead of `@modelcontextprotocol/sdk`. `@modelcontextprotocol/client` is now a runtime dependency (the conformance export needs it).
  - `createApp` takes a new optional `host` (the bind address). `/mcp` validates the Host header (DNS rebinding protection) on loopback binds and when the `BASE_URL` host is known: requests whose Host is not loopback or the `BASE_URL`/tunnel host get 403. Embedders behind a proxy that rewrites Host must set `baseUrl` to the public host.
  - For 2025-era clients, an unsupported `mcp-protocol-version` header now gets 400 (was 404).
  - The CLI smoke and oauth-smoke commands now also check that the server offers protocol 2026-07-28 via `server/discover`.
- 7951656: Upgrade the build and test toolchain: vite 8 (Rolldown/Oxc), `@vitejs/plugin-react` 6, vitest 5, esbuild 0.28 and React Compiler 1.0 (`babel-plugin-react-compiler` via `@rolldown/plugin-babel`).

  Migration notes for pack authors:

  - The `@openautoforum/server/conformance` export now peers on `vitest@^5`. Update the `vitest` dev dependency of your pack's conformance setup to `^5`.
  - vitest 5 no longer depends on `vite` directly; it is a required peer. npm, Bun and Deno install it automatically, and so does pnpm with its default `auto-install-peers=true`. With Yarn, or pnpm with `auto-install-peers=false`, add `vite` (`^6.4.0 || ^7 || ^8`) as a dev dependency.
  - vitest 5 enables `clearMocks` by default and no longer looks up config files from parent directories; see the [vitest 5 migration guide](https://vitest.dev/guide/migration) if your pack has its own tests besides conformance.

### Patch Changes

- c5f7085: Widgets load reliably through `openauto start --tunnel`: each widget is built as one self-contained bundle and inlined into its `ui://widget/*.html` resource, so the host fetches nothing from the server to render it, and responses are gzip-compressed. Through a Cloudflare Quick Tunnel the cold load of the old asset waterfall took 2–17 s and could time the widget out in ChatGPT; the inlined widget renders about 0.1 s after the resource arrives. `openauto smoke` accepts an inlined widget bundle.
- 9b7b688: Reject MCP requests whose `Origin` header is not localhost when `BASE_URL` is a loopback URL, closing the DNS rebinding gap that Host validation alone left open. Public and `--tunnel` deployments are unchanged.
- 532fa56: Node.js >= 24 is now required; upgrade `@hono/node-server` to 2.x.
- 55f4e76: Upgrade the widget UI libraries and the logger: `react-intl` 12, `lucide-react` 1.x, `@hookform/resolvers` 7 and `pino` 10 (a runtime dependency).

  - `lucide-react` 1.x redraws two icons in the inventory gallery widget: the "List" view toggle and the "More filters" (`SlidersHorizontal`) icon. No other widget rendering changes.
  - `pino` 10 requires Node.js >= 20; this package already requires Node.js >= 24.
- 7a515bf: Product comparison copy now comes from the shared widget catalogs (with ICU plurals), the loading indicators' accessible name is localized, and a stray es-MX-only message was removed. New tests keep the en-US, es-MX and pt-BR catalogs in lockstep and fail on hardcoded user-facing strings in widget components.
- Updated dependencies [532fa56]
  - @openautoforum/standards@0.2.0
  - @openautoforum/brand-pack@0.2.0
