<p align="center">
  <a href="https://www.openautoforum.org/"><img src=".github/assets/brand/banner.png" alt="Open Auto: Building the shared foundation for AI-native automotive retail" width="100%"></a>
</p>

<p align="center">
  <a href="https://www.npmjs.com/package/@openautoforum/cli"><img src="https://img.shields.io/npm/v/@openautoforum/cli?color=FFCC00&amp;labelColor=000000" alt="Latest CLI version on npm"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-Apache--2.0-FFCC00?labelColor=000000" alt="License: Apache 2.0"></a>
  <img src="https://img.shields.io/badge/node-%3E%3D24-FFCC00?labelColor=000000" alt="Node.js 24 or newer">
  <a href="https://modelcontextprotocol.io"><img src="https://img.shields.io/badge/MCP-server-FFCC00?labelColor=000000" alt="MCP server"></a>
  <a href="https://www.openautoforum.org/"><img src="https://img.shields.io/badge/web-openautoforum.org-FFCC00?labelColor=000000" alt="openautoforum.org"></a>
</p>

# Open Auto

[Open Auto](https://www.openautoforum.org/) brings the industry together to develop open-source reference implementations for AI-native automotive retail.

This repository is its open-source reference implementation: an MCP server that brings service scheduling, inventory search and product comparison to ChatGPT and other AI assistants, as tools and interactive widgets. Everything is driven by a **brand pack**: a small TypeScript module with configuration and data providers, so you can swap the fictional demo brand for your own.

## Quick start

Prefer to build locally? See [Run from a checkout](docs/development.md#run-from-a-checkout).

Requires Node.js 24 or newer.

```bash
npx @openautoforum/cli start --tunnel
```

This starts the server with the fictional demo brand behind a public HTTPS URL and prints a banner:

```text
  Open Auto is running: Kestrel Motors

  MCP URL   https://<random-words>.trycloudflare.com/mcp

  Demo accounts (demo data only; any password works):
    avery.holloway@example.com  (Avery Holloway)
    ...
```

## Connect to ChatGPT

1. In ChatGPT, open **Settings → Apps & Connectors → Advanced** and turn on **Developer mode**.
2. **Create connector**, then paste the MCP URL from the banner (ending in `/mcp`).
3. Set **Authentication** to **OAuth** and sign in with one of the demo accounts. Any password works.

The public URL is a Cloudflare Quick Tunnel, meant for demos: see its [limits](docs/development.md#quick-tunnel-limits).

## Architecture

```mermaid
flowchart LR
    Pack["Brand pack<br/>config + providers"] --> Server["@openautoforum/server<br/>MCP tools, widgets, mock OAuth"]
    Server -- "MCP over HTTP (/mcp)" --> Client["MCP client<br/>(ChatGPT, ...)"]
    CLI["@openautoforum/cli<br/>openauto start"] -- "loads pack, binds port" --> Server
    CLI -. "optional Quick Tunnel" .-> Tunnel["Cloudflare tunnel"]
    Tunnel -.-> Client
```

One pack is active per process. The server never trusts the browser: widgets receive only an allowlisted, browser-safe slice of the pack configuration.

## npm packages

The [latest Open Auto MCP release](https://github.com/OpenAutoForum/openauto/releases/latest) lists the exact package versions tested together.

| Package | Use it to |
| --- | --- |
| [`@openautoforum/cli`](https://www.npmjs.com/package/@openautoforum/cli) | Start the server, validate packs and test a deployment. |
| [`@openautoforum/server`](https://www.npmjs.com/package/@openautoforum/server) | Embed the MCP server in your own application. |
| [`@openautoforum/brand-pack`](https://www.npmjs.com/package/@openautoforum/brand-pack) | Define a brand pack and its data providers. |
| [`@openautoforum/standards`](https://www.npmjs.com/package/@openautoforum/standards) | Work with shared automotive schemas and types. |
| [`@openautoforum/example-oem`](https://www.npmjs.com/package/@openautoforum/example-oem) | Try the fictional Kestrel Motors demo pack. |

## Create your own pack

The fastest way: paste the prompt in [docs/create-a-demo-prompt.md](docs/create-a-demo-prompt.md) into your coding agent (Claude Code, Codex, Cursor and similar), fill in your brand, market and modules, and it builds, validates and smoke-tests a pack for you. To do it by hand, see [docs/create-a-pack.md](docs/create-a-pack.md).

## Security notice

- The mock OAuth and JWT implementation is **not a production identity provider**. Any password is accepted for the demo accounts.
- The bundled data is **fictional demo data**. Do not put real customer or dealer data in a pack you publish.
- With `--tunnel`, or when bound beyond loopback (e.g. `--host 0.0.0.0`), the server uses a random per-run JWT secret unless `JWT_SECRET` is set, so sign-ins do not survive a restart. With a non-loopback `--base-url`/`BASE_URL`, `start` requires `JWT_SECRET`.

## Get involved

- **OEMs, dealers and partners:** [request a briefing](https://openautoforum.org/request-a-briefing) and choose your stakeholder type.
- **Technical contributors:** the project is not accepting outside contributions or pull requests yet; [request a briefing](https://openautoforum.org/request-a-briefing) and choose "Technical Contributor".
- **General, media and event questions:** use the [contact page](https://openautoforum.org/contact) or write to [contact@openautoforum.org](mailto:contact@openautoforum.org).
- **News:** follow [Open Auto on LinkedIn](https://www.linkedin.com/company/openautoforum/).

## Development

Building, testing (unit, widget browser and sunpeak widget end-to-end tests) and self-hosting with Docker are covered in the [development guide](docs/development.md).

## License

Copyright 2026 Open Auto, Inc.

Licensed under the [Apache License, Version 2.0](LICENSE); see [NOTICE](NOTICE). Third-party licenses are listed in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

Open Auto and the Open Auto logo are trademarks of Open Auto, Inc. and are not licensed under Apache 2.0.
