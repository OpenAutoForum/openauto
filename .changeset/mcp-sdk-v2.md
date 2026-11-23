---
"@openauto/server": minor
"@openauto/cli": minor
---

Upgrade to MCP SDK v2 and serve protocol 2026-07-28 alongside 2025-era clients on `/mcp`.

Migration notes for embedders:

- `@openauto/server` APIs that expose MCP types now use the SDK v2 types (`@modelcontextprotocol/server` / `@modelcontextprotocol/client`) instead of `@modelcontextprotocol/sdk`. `@modelcontextprotocol/client` is now a runtime dependency (the conformance export needs it).
- `createApp` takes a new optional `host` (the bind address). `/mcp` validates the Host header (DNS rebinding protection) on loopback binds and when the `BASE_URL` host is known: requests whose Host is not loopback or the `BASE_URL`/tunnel host get 403. Embedders behind a proxy that rewrites Host must set `baseUrl` to the public host.
- For 2025-era clients, an unsupported `mcp-protocol-version` header now gets 400 (was 404).
- The CLI smoke and oauth-smoke commands now also check that the server offers protocol 2026-07-28 via `server/discover`.
- The `vitest` peer range is unchanged until the toolchain upgrade.
