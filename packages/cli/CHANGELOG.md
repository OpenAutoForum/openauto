# @openautoforum/cli

## 0.3.0

### Minor Changes

- 08acb5e: Add `openauto --version` and `openauto -v` to print the installed CLI version, including prerelease suffixes.

## 0.2.0

### Minor Changes

- 1db530b: Upgrade to MCP SDK v2 and serve protocol 2026-07-28 alongside 2025-era clients on `/mcp`.

  Migration notes for embedders:

  - `@openautoforum/server` APIs that expose MCP types now use the SDK v2 types (`@modelcontextprotocol/server` / `@modelcontextprotocol/client`) instead of `@modelcontextprotocol/sdk`. `@modelcontextprotocol/client` is now a runtime dependency (the conformance export needs it).
  - `createApp` takes a new optional `host` (the bind address). `/mcp` validates the Host header (DNS rebinding protection) on loopback binds and when the `BASE_URL` host is known: requests whose Host is not loopback or the `BASE_URL`/tunnel host get 403. Embedders behind a proxy that rewrites Host must set `baseUrl` to the public host.
  - For 2025-era clients, an unsupported `mcp-protocol-version` header now gets 400 (was 404).
  - The CLI smoke and oauth-smoke commands now also check that the server offers protocol 2026-07-28 via `server/discover`.

### Patch Changes

- c5f7085: Widgets load reliably through `openauto start --tunnel`: each widget is built as one self-contained bundle and inlined into its `ui://widget/*.html` resource, so the host fetches nothing from the server to render it, and responses are gzip-compressed. Through a Cloudflare Quick Tunnel the cold load of the old asset waterfall took 2–17 s and could time the widget out in ChatGPT; the inlined widget renders about 0.1 s after the resource arrives. `openauto smoke` accepts an inlined widget bundle.
- 532fa56: Node.js >= 24 is now required; upgrade `@hono/node-server` to 2.x.
- Updated dependencies [c5f7085]
- Updated dependencies [9b7b688]
- Updated dependencies [1db530b]
- Updated dependencies [532fa56]
- Updated dependencies [7951656]
- Updated dependencies [55f4e76]
- Updated dependencies [7a515bf]
  - @openautoforum/server@0.2.0
  - @openautoforum/brand-pack@0.2.0
  - @openautoforum/example-oem@0.2.0
