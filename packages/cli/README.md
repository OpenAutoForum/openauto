# @openautoforum/cli

The `openauto` command for [Open Auto](https://github.com/OpenAutoForum/openauto): start a demo MCP server for agentic retail automotive experiences, optionally behind a public HTTPS tunnel, validate brand packs and smoke-test deployments.

Requires Node.js 24 or newer.

## Quick start

```bash
npx @openautoforum/cli start --tunnel
```

This starts the server with the fictional demo brand (`@openautoforum/example-oem`), opens a Cloudflare Quick Tunnel and prints the MCP URL and the demo accounts. Add the MCP URL to ChatGPT as a connector with OAuth authentication and sign in with a demo account; any password works. See the [repository README](https://github.com/OpenAutoForum/openauto#connect-to-chatgpt) for the steps and the Quick Tunnel limits.

Without `--tunnel` the server listens on `http://127.0.0.1:3200` only. To install the command instead of using `npx`: `npm install -g @openautoforum/cli`.

## Commands

```text
openauto start [--pack <pkg>] [--port 3200] [--locale <tag>] [--tunnel] [--host <addr>] [--base-url <url>]
openauto pack validate <pkg>
openauto smoke <url>
openauto oauth-smoke <url> [--account <email>]
openauto --version
openauto --help
```

- `--version` or `-v` prints the installed CLI version, including any prerelease suffix.
- `start --tunnel` exposes the server through a Quick Tunnel. With `--tunnel` or a non-loopback `--host`, the server uses a random per-run JWT secret unless `JWT_SECRET` is set, so connector sign-ins do not survive a restart.
- `start --host 0.0.0.0 --base-url https://demo.your-host.example` serves behind your own reverse proxy. A non-loopback base URL requires `JWT_SECRET`. `--base-url` cannot be combined with `--tunnel`.
- `--locale` forces the conversation language: `en`, `es` or `pt` (for example `pt-BR`).
- `pack validate` checks a brand pack package or file and lists every config error.
- `smoke` runs unauthenticated end-to-end checks (health, OAuth discovery, MCP, widgets) against a running server; `oauth-smoke` signs in with a demo account and calls a protected tool.

## Environment variables

| Variable | Meaning |
| --- | --- |
| `PORT` | Port to listen on (default `3200`); `--port` wins. |
| `PACK` | Brand pack package or path (default `@openautoforum/example-oem`); `--pack` wins. |
| `OPENAUTO_HOST` | Address to bind (default `127.0.0.1`); `--host` wins. |
| `BASE_URL` | Public URL used for OAuth and widgets; `--base-url` wins. Ignored with `--tunnel`. |
| `JWT_SECRET` | Signing secret for the mock OAuth tokens. Required with a non-loopback base URL; generate one with `openssl rand -hex 32`. |
| `OPEN_AUTO_LOCALE` | Forces the conversation language, like `--locale`; `--locale` wins. |
| `OPEN_AUTO_MODULES` | Comma-separated modules to enable (default: the pack's modules). |
| `DEALER_SEARCH_SCOPE` | Dealer search scope, e.g. a radius in miles (`25`) or `country:<code>`. |

The mock OAuth server is **not a production identity provider**, and the bundled data is fictional demo data.

## More

- [Repository and documentation](https://github.com/OpenAutoForum/openauto)
- [Create a brand pack](https://github.com/OpenAutoForum/openauto/blob/main/docs/create-a-pack.md)
