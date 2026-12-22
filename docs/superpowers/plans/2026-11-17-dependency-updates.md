# Dependency Updates and Automated Security Patches Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Every dependency on its latest version, the MCP server serving protocol `2026-07-28` alongside 2025-era clients, Node 24 LTS, and Dependabot keeping it all current.

**Architecture:** Four sequential PRs, each branched from an updated `main` and green on the full CI gate before the next starts: (1) security fix, Node 24, patches, Dependabot; (2) MCP SDK v2 stack; (3) build/test toolchain majors; (4) UI library majors, Actions majors, removal of temporary Dependabot ignores.

**Tech Stack:** pnpm 10 workspaces, turbo, TypeScript, Hono, `@modelcontextprotocol/{server,client,core,hono}` 2.x, `@modelcontextprotocol/ext-apps` 2.x, vite, vitest, Playwright, Biome, changesets, Dependabot.

**Spec:** `docs/superpowers/specs/2026-11-17-dependency-updates-design.md`

## Global Constraints

- Latest published version of every direct dependency, majors included; never pin an old version unless a blocker is written in the PR description.
- Node 24 LTS: `engines.node` `>=24`, CI `node-version: 24`, Docker `node:24.x-alpine` latest patch (today `24.22.3-alpine`), `@types/node` `^24`.
- Keep each package's version-spec style: exact pins stay exact (`vitest`, `turbo`, `@biomejs/biome`, `@playwright/test` in `e2e/apps`, `sunpeak`, `babel-plugin-react-compiler`), carets stay carets.
- The Playwright image tag in `ci.yml` (`browser`, `apps-e2e`, `apps-visual`) always equals the resolved `@playwright/test` version.
- Changesets: published fixed group stays on 0.x. PR 1 `patch`; PRs 2 and 3 `minor` (breaking, with a migration note); PR 4 `patch`, or `minor` if a public surface changes.
- GitHub Actions stay SHA-pinned with a `# vX.Y.Z` tag comment.
- Commits: Conventional Commits, English, imperative. Repo history has no Jira scope, so use `chore(deps): …`, `ci(deps): …`, `feat(server): …`.
- Quality gate per task, from the repo root: `pnpm install && pnpm build && pnpm typecheck && pnpm lint && pnpm format && pnpm test`, plus the JSON Schema drift check (`pnpm --filter @openautoforum/standards generate:json-schema && git diff --exit-code packages/standards/src/json-schema`). Tasks that touch widgets or transport also run `pnpm --filter @openautoforum/server test:browser` and `pnpm test:apps`.
- PR 2 does not merge until Weslley signs off the real-host checklist in its description.

## Review Focus

1. **`--tunnel` with a 2025-era client** (ChatGPT/Claude through Quick Tunnels, no SSE): `initialize` and `tools/call` must come back as `application/json`, not `text/event-stream`. Test owned by Task 5.
2. **Per-tool auth after the SDK swap:** an authenticated `tools/call` must still reach the tool with the bearer token's claims, and an unauthenticated call to an auth-gated tool must still get the auth challenge, not a crash. Test owned by Task 5.
3. **Transport rejections stay non-500:** bad `Accept` → 406, unknown `mcp-protocol-version` → its 4xx with a JSON-RPC error body, modern request with unsupported version → 400 `-32022`. Tests owned by Task 5.
4. **DNS rebinding check vs. real hosts:** a request whose `Host` is the `BASE_URL` host, or the tunnel host, must pass; a foreign `Host` on a loopback bind must get 403. Test owned by Task 5.
5. **Node version gate in the CLI:** `openauto` on Node 22 must refuse with the existing friendly message, now naming 24. Test owned by Task 1.

---

## PR 1 — `chore/deps-security-node24` (security, Node 24, patches, Dependabot)

### Task 1: Move runtime to Node 24 LTS

**Files:**
- Modify: `package.json`, `packages/{brand-pack,server,cli,standards}/package.json`, `packs/example-oem/package.json` (`engines.node` → `>=24`)
- Modify: `.github/workflows/{ci,acceptance,release}.yml` (every `node-version: 22` → `24`)
- Modify: `Dockerfile` (both stages → `node:24.22.3-alpine`, or the newest 24.x patch at execution time)
- Modify: `packages/cli/src/node-version.ts:3` `MIN_NODE_VERSION` → `'24.0.0'`
- Modify: `@types/node` → `^24` in root, `packages/cli`, `packages/server`, `e2e/apps`
- Modify: `docs/development.md:60`, `docs/create-a-demo-prompt.md:50,110` (22 → 24)
- Test: `packages/cli/src/node-version.test.ts`

- [ ] **Step 1:** Update `node-version.test.ts`: `assertNodeVersion('22.13.0')` throws `Open Auto needs Node >= 24.0.0 (found 22.13.0)`; `assertNodeVersion('24.0.0')` does not throw; the explicit-minimum case stays as is.
- [ ] **Step 2:** Run `pnpm --filter @openautoforum/cli test -- node-version`. Expected: FAIL.
- [ ] **Step 3:** Apply the engines, minimum constant, workflow, Dockerfile, `@types/node` and docs changes above; `pnpm install`.
- [ ] **Step 4:** Run the quality gate. Expected: all green; fix any type error that `@types/node` 24 surfaces.
- [ ] **Step 5:** `docker build -t openauto:node24 .` succeeds (skip with a note in the PR if Docker is unavailable).
- [ ] **Step 6:** Commit `chore(deps): move runtime to Node 24 LTS`.

### Task 2: Fix the advisory and apply patch updates

**Files:**
- Modify: `packages/cli/package.json`, `packages/server/package.json` (`@hono/node-server` → `^2.1.9`), `packages/cli/src/commands/start.ts` if the `createAdaptorServer` API changed
- Modify: `hono` latest, `turbo` exact latest, `@playwright/test` latest in `packages/server` and exact in `e2e/apps`, `sunpeak` exact latest
- Modify: `.github/workflows/ci.yml` Playwright image tag → `v<resolved @playwright/test>-noble`
- Test: `packages/cli/src/commands/start.test.ts`

- [ ] **Step 1:** Bump the packages above; `pnpm install`.
- [ ] **Step 2:** Run `pnpm audit`. Expected: `No known vulnerabilities found`.
- [ ] **Step 3:** Run the quality gate plus `test:browser` and `test:apps`. Expected: green; adapt `start.ts` to the 2.x API if typecheck fails.
- [ ] **Step 4:** Commit `fix(deps): upgrade @hono/node-server to 2.x and apply patch updates`.

### Task 3: Dependabot, docs, changeset; open PR 1

**Files:**
- Create: `.github/dependabot.yml`
- Modify: `docs/development.md` (new "Dependency updates" subsection, next to the Playwright note at line ~108)
- Create: `.changeset/<name>.md` (`patch` for the fixed group: Node 24 engines, `@hono/node-server` 2)

`dependabot.yml` contents (decisions; write it as YAML):
- `version: 2`.
- `npm`, directory `/`, `schedule.interval: weekly`, `open-pull-requests-limit: 10`, `commit-message.prefix: chore(deps)`, `versioning-strategy: increase`.
  - Groups: `playwright` = `@playwright/test` (own group so the image-tag bump is visible); `minor-and-patch` = `*` with `update-types: [minor, patch]`.
  - `ignore`: `@types/node` `version-update:semver-major`; and, marked with a `# TEMPORARY: handled by PR 2-4, remove in PR 4` comment, `version-update:semver-major` for `typescript`, `vite`, `@vitejs/plugin-react`, `vitest`, `esbuild`, `@biomejs/biome`, `@modelcontextprotocol/*`, `@hono/mcp`, `react-intl`, `lucide-react`, `@hookform/resolvers`, `pino`, `pino-pretty`.
- `github-actions`, directory `/`, weekly, `commit-message.prefix: ci(deps)`, one group `actions` = `*`; TEMPORARY ignore of `version-update:semver-major` for `*` (removed in PR 4).
- `docker`, directory `/`, weekly, `commit-message.prefix: chore(deps)`, ignore `node` `version-update:semver-major`.

- [ ] **Step 1:** Write `.github/dependabot.yml` as above and validate it: `npx --yes @bugron/validate-dependabot-yaml .github/dependabot.yml` (or the GitHub schema via `npx --yes ajv-cli`); expected: valid.
- [ ] **Step 2:** Add the docs subsection: what Dependabot opens, that `@playwright/test` PRs must also bump the image tag and regenerate baselines, and that Node majors are moved by hand to the next LTS.
- [ ] **Step 3:** Add the changeset; run `pnpm changeset status`. Expected: the fixed group listed as patch.
- [ ] **Step 4:** Commit `ci(deps): configure Dependabot version and security updates`, plus the spec and plan docs in a `docs:` commit.
- [ ] **Step 5:** Push and open PR 1 to `main` with a checklist for Weslley: Settings → Code security → enable Dependency graph, Dependabot alerts, Dependabot security updates.

---

## PR 2 — `feat/mcp-sdk-v2` (MCP stack, protocol 2026-07-28)

Before starting: read https://ts.sdk.modelcontextprotocol.io/v2/migration/upgrade-to-v2.html, `/v2/protocol-versions.html`, `/v2/serving/hono.html`, `/v2/serving/legacy-clients.html`, and the `@modelcontextprotocol/ext-apps` 2.x changelog.

### Task 4: Swap the SDK packages and tool registration

**Files:**
- Modify: `packages/server/package.json`: remove `@modelcontextprotocol/sdk` and `@hono/mcp`; add `@modelcontextprotocol/server`, `@modelcontextprotocol/client` (dev, for conformance/tests), `@modelcontextprotocol/core` if imported directly, `@modelcontextprotocol/ext-apps` latest 2.x
- Modify: `packages/server/src/server.ts`, `packages/server/src/tools/*.ts` (21 files), `packages/server/src/widgets/resources.ts`, `packages/server/src/lib/request-context.ts`, `packages/server/src/lib/errors.ts`, `packages/server/src/conformance/{client,index}.ts`, `packages/server/src/test-support/*`, `packages/server/tests/browser/*`
- Modify: `packages/server/tsconfig*.json`: `"types": ["node"]` (required by the v2 `.d.mts`)
- Test: `packages/server/src/conformance/conformance.test.ts`, `packages/server/src/lib/request-context.test.ts`, existing tool tests

Import mapping (all from the v2 package root, no deep paths):
- `@modelcontextprotocol/sdk/server/mcp.js` `McpServer` → `@modelcontextprotocol/server`
- `@modelcontextprotocol/sdk/types.js` (`CallToolRequest`, `CallToolResult`, `ListToolsResultSchema`) → `@modelcontextprotocol/server` (types) / `@modelcontextprotocol/client` (client-side schema use); replace `ListToolsResultSchema` with the v2 equivalent named in the migration guide
- `@modelcontextprotocol/sdk/server/auth/types.js` `AuthInfo` → `@modelcontextprotocol/server`
- `@modelcontextprotocol/sdk/inMemory.js` `InMemoryTransport` → `@modelcontextprotocol/server`
- `@modelcontextprotocol/sdk/client/index.js` `Client` → `@modelcontextprotocol/client`
- Tool handler second argument: v1 `extra` → v2 context; auth is `ctx.http.authInfo`. `getAuthInfo` in `request-context.ts` takes the v2 context type and reads it there; locale `_meta` reading moves to wherever v2 exposes request `_meta` on the context.

- [ ] **Step 1:** Update `request-context.test.ts` to build the v2 context shape (auth under `http.authInfo`) and keep its existing assertions.
- [ ] **Step 2:** Run `pnpm --filter @openautoforum/server test -- request-context`. Expected: FAIL.
- [ ] **Step 3:** Swap dependencies, apply the import mapping and the context change, update the conformance in-memory client to v2.
- [ ] **Step 4:** Run `pnpm --filter @openautoforum/server typecheck && pnpm --filter @openautoforum/server test`. Expected: green, with `app.ts` still failing only where Task 5 replaces the transport (stub-compile is acceptable only if Tasks 4 and 5 land in one commit).
- [ ] **Step 5:** Commit `feat(server): migrate tools to MCP SDK v2 and ext-apps 2` (squash with Task 5 if `app.ts` cannot compile in between).

### Task 5: Serve 2026-07-28 and 2025-era clients over Hono

**Files:**
- Modify: `packages/server/src/app.ts:150-175` (the `/mcp` route), `packages/server/src/auth/mcp-auth-handler.ts`
- Modify: `packages/server/package.json`: add `@modelcontextprotocol/hono`
- Test: `packages/server/src/app.transport-errors.test.ts`, new `packages/server/src/app.protocol-eras.test.ts`, `packages/server/src/app.test.ts`

Shape (decided):
- `const modern = createMcpHandler(createMcpServer, { legacy: 'reject', responseMode: getRuntime().jsonResponse ? 'json' : 'auto' })`, built once per `createApp`.
- Route: `if (await isLegacyRequest(c.req.raw))` → per-request `new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: getRuntime().jsonResponse })`, `createMcpServer().connect(transport)`, `transport.handleRequest(c.req.raw, { parsedBody, authInfo })`; else `modern.fetch(c.req.raw, { parsedBody, authInfo })`.
- `perToolAuth` keeps setting `c.set('auth', authInfo)`; the route passes `c.get('auth')` as `authInfo`.
- Rejections: v2 returns `Response`s with status and JSON-RPC body instead of throwing `HTTPException`; return them as-is and keep the `logger.warn` for status ≥ 400 with `accept` and `mcp-protocol-version`. Only unexpected throws become the 500 JSON.
- DNS rebinding: `app.use('/mcp', hostHeaderValidation([...localhostAllowedHostnames(), baseUrlHost, tunnelHost].filter(Boolean)))` only when the server is bound to loopback or a `BASE_URL`/tunnel host is known; no host validation otherwise.

- [ ] **Step 1:** Write `app.protocol-eras.test.ts`:
  - `legacy initialize with protocolVersion 2025-11-25 returns 200 and protocolVersion 2025-11-25`
  - `server/discover lists 2026-07-28 in supported versions`
  - `modern tools/list with the 2026-07-28 _meta envelope returns the tool list`
  - `with jsonResponse, legacy initialize and tools/call answer application/json` (Review Focus 1)
  - `with jsonResponse, modern tools/list answers application/json`
  - `authenticated tools/call on an auth-gated tool sees the token claims; unauthenticated gets the auth challenge result` (Review Focus 2; reuse the bearer token helper from `app.test.ts`)
  - `Host equal to the BASE_URL host passes; Host evil.example on a loopback bind gets 403` (Review Focus 4)
- [ ] **Step 2:** In `app.transport-errors.test.ts`, bump the `initialize` fixture to `2025-11-25` and add `modern request with protocol version 1999-01-01 returns 400 with error code -32022` (Review Focus 3). Keep the 406 and 404 cases.
- [ ] **Step 3:** Run `pnpm --filter @openautoforum/server test -- app.`. Expected: new tests FAIL.
- [ ] **Step 4:** Implement the route as decided above.
- [ ] **Step 5:** Run the quality gate plus `test:browser` and `test:apps`. Expected: green.
- [ ] **Step 6:** Commit `feat(server): serve MCP 2026-07-28 alongside 2025-era clients`.

### Task 6: Widgets on ext-apps 2

**Files:**
- Modify: `packages/server/widgets/inventory-app/app/*`, `packages/server/widgets/shared/hooks/*`, `packages/server/widgets/shared/utils/*`, `packages/server/widgets/update-wizard/hooks/*` (imports of `@modelcontextprotocol/ext-apps`, `/app-bridge`, `/react`)
- Test: `packages/server/tests/browser/*`, `e2e/apps/tests/*`

- [ ] **Step 1:** Apply the ext-apps 2.x client API changes from its changelog.
- [ ] **Step 2:** Run `pnpm build && pnpm --filter @openautoforum/server test:browser && pnpm test:apps`. Expected: green; no widget test edited to pass unless the changelog documents the behaviour change (note it in the PR).
- [ ] **Step 3:** Commit `feat(server): move widgets to ext-apps 2`.

### Task 7: CLI smoke proves both eras; changeset; open PR 2

**Files:**
- Modify: `packages/cli/src/lib/mcp-client.ts` (`INITIALIZE_PARAMS.protocolVersion` → `'2025-11-25'`; export `DISCOVER_REQUEST = { jsonrpc: '2.0', id, method: 'server/discover', params: <per v2 spec> }`)
- Modify: `packages/cli/src/commands/smoke.ts`, `packages/cli/src/commands/oauth-smoke.ts` (after the legacy handshake, run `server/discover` and fail with `MCP server does not offer protocol 2026-07-28` when absent)
- Modify: `packages/server/src/app.transport-errors.test.ts` fixture already done in Task 5
- Create: `.changeset/<name>.md` (`minor`; migration note: SDK v2 types in the public server API, `vitest` peer unchanged until PR 3)
- Test: `packages/cli/src/commands/smoke.test.ts`, `oauth-smoke.test.ts`

- [ ] **Step 1:** Add `smoke passes when the server offers 2026-07-28` and `smoke fails naming 2026-07-28 when discover does not offer it` to `smoke.test.ts` (mirror for `oauth-smoke.test.ts`).
- [ ] **Step 2:** Run `pnpm --filter @openautoforum/cli test -- smoke`. Expected: FAIL.
- [ ] **Step 3:** Implement the discover check.
- [ ] **Step 4:** Run the quality gate and `scripts/acceptance.sh` (needs Docker). Expected: green.
- [ ] **Step 5:** Commit `feat(cli): check MCP 2026-07-28 support in smoke tests`; add the changeset in `chore: add changeset for MCP SDK v2`.
- [ ] **Step 6:** Open PR 2 with this blocking checklist for Weslley (real host via `pnpm openauto start --tunnel`):
  - [ ] Claude connects; tools are listed
  - [ ] ChatGPT (developer mode) connects; tools are listed
  - [ ] each widget renders: inventory search, listing detail, comparison, customer vehicles, dealers, services, slots, capabilities
  - [ ] booking, update and cancellation wizards complete end to end
  - [ ] auth-gated tools prompt sign-in, then work after it

---

## PR 3 — `chore/deps-toolchain` (toolchain majors)

### Task 8: TypeScript 7

**Files:** every `package.json` with `typescript` (→ `^7`), `packages/tsconfig/*.json` and package `tsconfig*.json` for options TS 7 removed or renamed.

- [ ] **Step 1:** Bump; `pnpm install`; run `pnpm typecheck && pnpm build`.
- [ ] **Step 2:** Fix config deprecations and new errors at the source (no `// @ts-ignore`, no loosening `strict`). If a tool needs the TypeScript JS API and fails with 7, keep that tool's own `typescript` resolution and record it in the PR.
- [ ] **Step 3:** Quality gate green; commit `chore(deps): upgrade to TypeScript 7`.

### Task 9: vite 8, plugin-react 6, vitest 5, esbuild, tsx, React Compiler

**Files:** `packages/server/package.json` (`vite`, `@vitejs/plugin-react`, `@tailwindcss/vite`, `babel-plugin-react-compiler`, `tsx`), every `package.json` with `vitest` (exact latest 5.x) and `esbuild` (`^0.28`), root `tsx`; `packages/server/package.json` `peerDependencies.vitest` → `^5`; vite and vitest config files; `esbuild.config.mjs` files.

- [ ] **Step 1:** Bump; `pnpm install`.
- [ ] **Step 2:** Run the quality gate plus `test:browser` and `test:apps`; fix config breakages from the vite 8 / vitest 5 migration guides.
- [ ] **Step 3:** Changeset `minor`: pack authors' conformance setup needs `vitest@^5`.
- [ ] **Step 4:** Commit `chore(deps): upgrade vite, vitest and esbuild`.

### Task 10: Biome 2.6; open PR 3

- [ ] **Step 1:** Bump `@biomejs/biome` (exact); `pnpm exec biome migrate --write`; commit config-only changes as `chore(deps): upgrade Biome`.
- [ ] **Step 2:** `pnpm lint:fix && pnpm format:fix`; commit the mechanical diff alone as `style: apply Biome 2.6 formatting`.
- [ ] **Step 3:** Quality gate green; open PR 3.

---

## PR 4 — `chore/deps-ui-ci` (UI majors, Actions, cleanup)

### Task 11: UI libraries and logging

**Files:** `packages/server/package.json` (`react-intl`, `lucide-react`, `@hookform/resolvers`, `react-hook-form`, `radix-ui`, `tailwindcss`, `tailwind-merge`, `class-variance-authority`, `clsx`, `react`, `react-dom`, `@types/react*`, `pino`, `pino-pretty`, `zipcodes`, `zod`); same React versions in `e2e/apps`; widget sources for renamed `lucide-react` icons and `react-intl` API changes; `packages/server/src/lib/logger.ts` for pino 10.

- [ ] **Step 1:** Bump; `pnpm install`; quality gate plus `test:browser` and `test:apps`.
- [ ] **Step 2:** Fix breakages at the source. If rendering changes, run the CI `update_snapshots` workflow, review the baseline diff, and commit it separately.
- [ ] **Step 3:** Commit `chore(deps): upgrade UI libraries and pino`.

### Task 12: Actions majors, Dependabot cleanup; open PR 4

**Files:** `.github/workflows/{ci,acceptance,release}.yml`, `.github/dependabot.yml`

- [ ] **Step 1:** Pin `actions/checkout`, `actions/setup-node`, `pnpm/action-setup`, `actions/upload-artifact`, `changesets/action` and any other action to the latest release SHA (`gh api repos/<owner>/<repo>/releases/latest --jq .tag_name`, then `gh api repos/<owner>/<repo>/commits/<tag> --jq .sha`), tag in the comment; read each major's breaking notes (e.g. `setup-node` cache, `upload-artifact` name rules).
- [ ] **Step 2:** Remove every `# TEMPORARY` ignore from `dependabot.yml`; keep the `@types/node` and `node` image major ignores.
- [ ] **Step 3:** Run `pnpm -r outdated` (expected: empty) and `pnpm audit` (expected: no vulnerabilities).
- [ ] **Step 4:** Commit `ci(deps): upgrade GitHub Actions and drop temporary Dependabot ignores`; open PR 4; CI green on all workflows, including a manual `workflow_dispatch` run of `ci.yml`.
