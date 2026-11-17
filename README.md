<p align="center">
  <a href="https://www.openautoforum.org/"><img src=".github/assets/brand/banner.png" alt="Open Auto: Building the shared foundation for AI-native automotive retail" width="100%"></a>
</p>

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-Apache--2.0-FFCC00?labelColor=000000" alt="License: Apache 2.0"></a>
  <img src="https://img.shields.io/badge/node-%3E%3D22.13-FFCC00?labelColor=000000" alt="Node.js 22.13 or newer">
  <a href="https://modelcontextprotocol.io"><img src="https://img.shields.io/badge/MCP-server-FFCC00?labelColor=000000" alt="MCP server"></a>
  <a href="https://www.openautoforum.org/"><img src="https://img.shields.io/badge/web-openautoforum.org-FFCC00?labelColor=000000" alt="openautoforum.org"></a>
</p>

# Open Auto

Open Auto is an open-source MCP server for agentic retail automotive experiences. It exposes service scheduling, inventory search and product comparison as tools and interactive widgets that ChatGPT and other MCP clients can call. Everything is driven by a **brand pack**: a small TypeScript module with configuration and data providers, so you can swap the fictional demo brand for your own.

## Quick start

Requires Node.js 22.13 or newer and git. The packages are not on npm yet, so run it from a checkout of this repository:

```bash
git clone https://github.com/OpenAutoForum/openauto.git
cd openauto
corepack enable        # provides the pinned pnpm version
pnpm install
pnpm start --tunnel
```

This builds the packages, starts the server with the fictional demo brand, opens a public HTTPS Cloudflare Quick Tunnel and prints a banner:

```text
  Open Auto is running: Kestrel Motors

  MCP URL   https://<random-words>.trycloudflare.com/mcp

  Demo accounts (demo data only; any password works):
    avery.holloway@example.com  (Avery Holloway)
    ...
```

Without `--tunnel` (`pnpm start`) the server listens on `http://127.0.0.1:3200` only. While you change code, use `pnpm dev --tunnel` instead: it rebuilds and restarts on every change and keeps the same public URL. The other CLI commands run the same way, after a build:

```bash
pnpm openauto smoke http://127.0.0.1:3200          # checks a running server's tools and widgets
pnpm openauto oauth-smoke http://127.0.0.1:3200    # checks the demo sign-in flow
pnpm openauto pack validate @openauto/example-oem
pnpm openauto --help
```

Once the packages are published to npm, no checkout is needed: `npx @openauto/cli start --tunnel` does the same.

## Connect to ChatGPT

1. In ChatGPT, open **Settings → Apps & Connectors → Advanced** and turn on **Developer mode**.
2. **Create connector**, then paste the MCP URL from the banner (ending in `/mcp`).
3. Set **Authentication** to **OAuth** and sign in with one of the demo accounts. Any password works.

Quick Tunnel limits:

- **No SSE.** Quick Tunnels do not support server-sent events, so with `--tunnel` the server answers MCP requests with plain JSON responses.
- **The URL changes on every restart** of `pnpm start --tunnel`. Re-add the connector after restarting, or use `pnpm dev --tunnel`, which keeps one URL while it runs.
- **No uptime guarantee.** Quick Tunnels are for demos and development.
- **First-use download.** If `cloudflared` is not on your `PATH`, the CLI downloads it once from GitHub releases over HTTPS. The download is not checksum-verified. Install `cloudflared` yourself to skip it.

## Local development

From a checkout, with the example pack:

```bash
pnpm start             # builds, then serves http://127.0.0.1:3200/mcp
pnpm start --tunnel    # the same behind a public HTTPS URL for ChatGPT
pnpm dev               # rebuilds on every change and restarts the server
pnpm dev --tunnel      # the same, keeping one public URL and one sign-in secret across restarts
```

Both accept every `openauto start` option, for example `pnpm dev --pack ./path/to/pack/dist/index.js --port 3300`.

Quality gates:

```bash
pnpm build
pnpm test                                      # unit and integration tests, plus script tests
pnpm typecheck
pnpm lint
pnpm format
pnpm scan                                      # content scan (needs the private denylist; CI runs it)
pnpm --filter @openauto/server test:browser    # widget browser tests (Playwright; first run: pnpm --filter @openauto/server exec playwright install)
```

## Packages

| Package | Purpose |
| --- | --- |
| `@openauto/standards` | Zod schemas and operation contracts shared by every package (the published language). |
| `@openauto/brand-pack` | Brand pack config schema, provider interfaces, `defineBrandPack`, `fromData`, `loadBrandPack`. |
| `@openauto/server` | MCP server, mock OAuth, tools and widgets for the active pack; `@openauto/server/conformance` test suite. |
| `@openauto/cli` | The `openauto` command: `start`, `pack validate`, `smoke`, `oauth-smoke`. |
| `@openauto/example-oem` | Fictional demo brand pack, used as the default and as a template. |

## Architecture

```mermaid
flowchart LR
    Pack["Brand pack<br/>config + providers"] --> Server["@openauto/server<br/>MCP tools, widgets, mock OAuth"]
    Server -- "MCP over HTTP (/mcp)" --> Client["MCP client<br/>(ChatGPT, ...)"]
    CLI["@openauto/cli<br/>openauto start"] -- "loads pack, binds port" --> Server
    CLI -. "optional Quick Tunnel" .-> Tunnel["Cloudflare tunnel"]
    Tunnel -.-> Client
```

One pack is active per process. The server never trusts the browser: widgets receive only an allowlisted, browser-safe slice of the pack configuration.

## Create your own pack

The fastest way: paste the prompt in [docs/create-a-demo-prompt.md](docs/create-a-demo-prompt.md) into your coding agent (Claude Code, Codex, Cursor and similar), fill in your brand, market and modules, and it builds, validates and smoke-tests a pack for you. To do it by hand, see [docs/create-a-pack.md](docs/create-a-pack.md).

## Security notice

- The mock OAuth and JWT implementation is **not a production identity provider**. Any password is accepted for the demo accounts.
- The bundled data is **fictional demo data**. Do not put real customer or dealer data in a pack you publish.
- With `--tunnel`, or when bound beyond loopback (e.g. `--host 0.0.0.0`), the server uses a random per-run JWT secret unless `JWT_SECRET` is set, so sign-ins do not survive a restart. With a non-loopback `--base-url`/`BASE_URL`, `start` requires `JWT_SECRET`.

## Self-hosting with Docker

```bash
docker build -t openauto .
docker run -p 3200:3200 -e BASE_URL=https://demo.your-host.example -e JWT_SECRET=$(openssl rand -hex 32) openauto
```

The image runs as the unprivileged `node` user and binds `0.0.0.0` inside the container. Configure it with environment variables: `PORT` (default 3200), `PACK` (default `@openauto/example-oem`), `BASE_URL` (the public URL used for OAuth and widgets; it cannot be combined with `--tunnel`), `JWT_SECRET` and, optionally, `OPEN_AUTO_LOCALE`, `OPEN_AUTO_MODULES` and `DEALER_SEARCH_SCOPE`. `start` refuses a non-loopback `BASE_URL` without `JWT_SECRET`, because the built-in demo secret is public; keep the secret stable across restarts so connector sign-ins survive. Outside Docker, `OPENAUTO_HOST` sets the bind address (same as `--host`). To try it locally:

```bash
docker run -p 127.0.0.1:3200:3200 -e BASE_URL=http://localhost:3200 openauto
node packages/cli/dist/bin.js smoke http://localhost:3200
```

Put a TLS-terminating reverse proxy in front of it for anything public.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

Copyright 2026 CI&T

Licensed under the [Apache License, Version 2.0](LICENSE); see [NOTICE](NOTICE). Third-party licenses are listed in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

Open Auto and the Open Auto logo are trademarks of their respective owner and are not licensed under Apache 2.0.
