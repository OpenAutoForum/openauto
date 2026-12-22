# Dependency updates and automated security patches — design

Date: 2026-11-17
Backlog items:
- Patch dependencies with security updates
- Automated security patches for dependencies

Related: the MCP transport/protocol version update tracked as issue 309 in the previous demos project (not accessible from this repo; scope inferred below).

## Intent

Security and stability. Bring every dependency in the monorepo to its latest version, with the MCP stack on the newest SDK and protocol revision, then keep it there automatically so the project never drifts this far again.

## Goals

- Zero known vulnerabilities in `pnpm audit`.
- Every direct dependency (all workspace packages, root devDependencies) on its latest published version, majors included.
- Runtime on Node 24 LTS (Node 22 leaves maintenance in April 2027): `engines`, CI `node-version`, Docker base, `@types/node` 24.
- MCP stack on the current official SDK generation (v2 split packages), serving the newest protocol revision `2026-07-28` (modern era, `server/discover`) while still serving 2025-era clients (`initialize`, up to `2025-11-25`), which is what ChatGPT and Claude speak today.
- CI tooling current too: GitHub Actions, the Playwright container image, the Docker base image.
- Dependabot keeps npm, GitHub Actions and Docker updated, and opens security PRs as soon as an advisory lands.

## Non-goals

- New features, refactors or behaviour changes beyond what an upgrade requires.
- Adopting a non-LTS Node line (runtime moves to Node 24 LTS, not 26 Current).
- Moving to Renovate or another bot.

## Anti-goals (a failure even if everything "builds")

- A widget that renders or behaves differently after the update without anyone deciding it should (e2e and visual baselines are the guard).
- MCP clients (ChatGPT, Claude, the CLI smoke test) failing to connect, or negotiating an older protocol than before.
- `--tunnel` (Cloudflare Quick Tunnels, no SSE) breaking because a response path streams SSE.
- One monolithic PR nobody can review or partially revert.
- Dependabot opening dozens of unreviewable PRs per week.

## Current state (2026-11-17)

- `pnpm audit`: 1 moderate — `@hono/node-server` <2.1.3, GHSA-rmxm-3fg6-px4f (`serveStatic` double decode). Note: the server uses its own `serveStatic` in `packages/server/src/app.ts`; `@hono/node-server` is only used for `createAdaptorServer` in `packages/cli/src/commands/start.ts`, so the advisory is not exploitable here, but the upgrade still clears the audit.
- 17 outdated direct deps. Patches: `hono`, `turbo`, `@playwright/test`, `sunpeak`. Majors: `typescript` 7, `vitest` 5, `vite` 8, `@vitejs/plugin-react` 6, `esbuild` 0.28, `@biomejs/biome` 2.6, `@types/node` 26 (root/cli still on 25), `react-intl` 12, `lucide-react` 1.x, `@hookform/resolvers` 7, `pino` 10, `@modelcontextprotocol/ext-apps` 2, `@hono/mcp` 0.3, `@hono/node-server` 2.
- MCP: `@modelcontextprotocol/sdk` 1.32.2 (already supports `2025-11-25` as latest). Transport is `@hono/mcp` `StreamableHTTPTransport` (stateless, `enableJsonResponse` toggled for tunnels). ~32 files import the SDK or `@hono/mcp`; 21 imports of ext-apps. The CLI smoke client hardcodes `protocolVersion: '2025-03-26'` (`packages/cli/src/lib/mcp-client.ts`).
- Upstream: SDK v2 is split into `@modelcontextprotocol/server`, `client`, `core` (2.4.0). Official Hono adapter is `@modelcontextprotocol/hono` 2.0.2 (`WebStandardStreamableHTTPServerTransport`, `createMcpHonoApp`, host-header validation). `ext-apps` 2.x peers on SDK v2. `@hono/mcp` 0.3.x still peers on SDK v1, so it gets replaced.
- GitHub Actions pinned by SHA on v4.x (`checkout` latest v7.0.1, `setup-node` v7.1.0, `pnpm/action-setup` v6.1.1, `upload-artifact` v7.0.2).
- Playwright container `mcr.microsoft.com/playwright:v1.65.0-noble` must match the resolved `@playwright/test` version (visual baselines are byte-exact).
- Docker base `node:22.23-alpine`; CI `node-version: 22`; `engines.node` `>=22.13.0`.
- Repo is private; Dependabot alerts are disabled (API 404). No `dependabot.yml`.
- Published packages (`standards`, `brand-pack`, `server`, `example-oem`, `cli`) are a changesets `fixed` group. `@openautoforum/server` exposes `vitest` as a peer (`^4.1.12`) for the conformance suite used by pack authors.

## Approaches considered

1. **One PR with everything.** Fastest to open; huge review, impossible to tell which upgrade broke a widget, no partial revert.
2. **One branch, one commit per group.** Bisectable, but everything lands together and the security fix waits on the slowest migration.
3. **Sequential PRs by risk** — chosen. Each PR is reviewable and revertible on its own, and the security fix ships first.

## Design

Four PRs, merged in order, each branched from the updated `main` and passing the full CI gate (`build`, JSON Schema drift check, `typecheck`, `lint`, `format`, `test` incl. conformance, browser tests, apps e2e, acceptance).

### PR 1 — Security fix + automation

- `@hono/node-server` → 2.x in `cli` and `server`; adapt `createAdaptorServer` usage if the API changed.
- Patch bumps: `hono`, `turbo`, `@playwright/test` + matching Playwright image tag in `ci.yml`, `sunpeak`.
- Node 24 LTS: `engines.node` → `>=24`, `node-version: 24` in every workflow, Docker base `node:24.x-alpine` (latest patch), `@types/node` → `^24` in every workspace (today mixed 25/26, which type APIs Node 24 may lack). The Playwright image is Ubuntu-based and unaffected.
- `.github/dependabot.yml`:
  - `npm` ecosystem at `/` (pnpm workspace is detected from the root lockfile), weekly.
  - Groups: one group for minor+patch of all deps; majors stay individual PRs. Security updates bypass groups (Dependabot default) so advisories land immediately.
  - `github-actions` ecosystem at `/`, weekly, grouped (SHA pins are updated with the tag comment).
  - `docker` ecosystem at `/`, weekly, ignoring Node major bumps (`node` image and `@types/node` majors are ignored; a Node major is a deliberate decision, moved to the next LTS by hand).
  - Temporary `ignore` entries for the majors PRs 2–4 handle (`typescript`, `vite`, `@vitejs/plugin-react`, `vitest`, `esbuild`, `@biomejs/biome`, `@modelcontextprotocol/*`, `@hono/mcp`, `react-intl`, `lucide-react`, `@hookform/resolvers`, `pino`, GitHub Actions majors), so the bot does not duplicate work in flight. Removed in PR 4. Security updates ignore these rules, so advisories still land.
  - `open-pull-requests-limit` capped to keep the queue reviewable; conventional commit prefix (`chore(deps)` / `ci(deps)`).
  - `@playwright/test` and the Playwright container image must move together, and Dependabot cannot bump the image tag inside workflow `container:` blocks. Put `@playwright/test` in its own group so its PR is easy to spot, and document in `docs/development.md` that such a PR must also bump the image tag.
- Repository settings (manual, Weslley as admin): enable Dependency graph, Dependabot alerts, Dependabot security updates.
- Changeset `patch` for the published fixed group, noting the Node 24 `engines` bump.

### PR 2 — MCP stack

- Replace `@modelcontextprotocol/sdk` with `@modelcontextprotocol/server` / `client` / `core` 2.x; rewrite imports (`server/mcp.js`, `client/index.js`, `inMemory.js`, `types.js`, `server/auth/types.js`) to the v2 entry points.
- Replace `@hono/mcp` with `createMcpHandler(createMcpServer, { legacy: 'reject', responseMode })` from `@modelcontextprotocol/server` for 2026-07-28 traffic, routed with `isLegacyRequest` so 2025-era requests go to a per-request `WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse })` (the SDK's documented legacy-routing pattern; needed because the built-in `legacy: 'stateless'` leg cannot set `enableJsonResponse`, which `--tunnel` requires). Modern `responseMode` is `'json'` when `getRuntime().jsonResponse`, else `'auto'`.
- Keep: stateless per-request server, the per-tool auth middleware (auth passes as `authInfo` in the handler/transport request options; tools read it from the v2 handler context instead of `extra.authInfo`), and passthrough of transport rejections (406/404/400/-32022) instead of 500.
- DNS rebinding protection: apply `@modelcontextprotocol/hono` `hostHeaderValidation` on `/mcp` with loopback hosts plus the hosts of `BASE_URL` and the tunnel; no validation change when bound to `0.0.0.0` without a known host.
- `@modelcontextprotocol/ext-apps` → 2.x (server `registerAppTool` / `registerAppResource`, client `app-bridge`, `react`).
- CLI smoke/oauth-smoke: legacy `initialize` offers `2025-11-25`, and a new check probes `server/discover` and asserts `2026-07-28` is offered, so the smoke proves both eras.
- Validation: conformance suite, acceptance script (localhost), apps e2e, browser tests.
- **Blocking manual check (Weslley):** connect a real MCP host (Claude and/or ChatGPT dev mode) to the server via tunnel and walk a checklist the builder writes in the PR description: connection (the hosts negotiate the 2025 era; the server must serve it), tool listing, each widget renders, booking/update/cancel wizards complete, auth-gated tools behave. PR 2 does not merge until Weslley signs it off.
- Changeset `minor` (breaking, but the packages stay on 0.x and were never published; no 1.0 until a release decision), with a migration note for pack authors on the SDK v2 types.

### PR 3 — Toolchain

- `typescript` 7, `vite` 8 + `@vitejs/plugin-react` 6, `vitest` 5, `esbuild` 0.28, `@biomejs/biome` 2.6 (run `biome migrate`, keep formatting diff in its own commit), `tsx` latest, `babel-plugin-react-compiler` latest.
- `@openautoforum/server` peer `vitest` range moves to `^5` (breaking for pack authors' conformance setup) → changeset `minor` with a note.
- If TS 7 blocks on a tool that needs the TS JS API, keep that tool's own `typescript` dependency where it resolves it, but the workspace compiles with 7.

### PR 4 — UI libraries + infra

- `react-intl` 12, `lucide-react` 1.x (icon renames), `@hookform/resolvers` 7, `react-hook-form`, `radix-ui`, `tailwindcss`, `tailwind-merge`, `pino` 10 + `pino-pretty`, other remaining majors.
- GitHub Actions to latest majors (SHA-pinned with tag comment) in `ci.yml`, `acceptance.yml`, `release.yml`.
- Remove the temporary Dependabot `ignore` entries added in PR 1.
- Visual baselines: if rendering changes, regenerate via the `update_snapshots` workflow and review diffs before committing.

## Decisions

By Weslley:
- Versioning: stay on 0.x; breaking changes are `minor` changesets.
- Runtime: Node 24 LTS.
- Real-host MCP check in PR 2: done by Weslley, blocks the merge.
- Weslley (repo admin) enables Dependency graph, Dependabot alerts and security updates.

Builder's calls (flag on review):
- Weekly cadence, grouped minor/patch, individual majors.
- `dependabot.yml` ships in PR 1 with temporary ignores, removed in PR 4.
- Exact version vs caret ranges: keep each package's existing style (exact pins stay exact).

## Open / left to the builder

- Exact v2 SDK API mapping for each import — read the SDK v2 migration guide during PR 2.
- Whether any library's latest major is incompatible with another's (e.g. `@vitejs/plugin-react` 6 requires `vite` 8; `sunpeak` peers) — resolve by updating together, never by pinning old unless a blocker is documented in the PR.
