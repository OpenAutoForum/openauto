<a href="../README.md"><picture><source media="(prefers-color-scheme: dark)" srcset="../.github/assets/brand/logo-white.svg"><img src="../.github/assets/brand/logo-black.svg" alt="Open Auto" width="160"></picture></a>

# Development

How to build, run, test and self-host Open Auto from a checkout of this repository. For what the project is and how to get in touch, see the [README](../README.md).

## Run from a checkout

Requires Node.js 24 or newer and git. The packages are not on npm yet, so run it from a checkout:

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

Without `--tunnel` (`pnpm start`) the server listens on `http://127.0.0.1:3200` only. The other CLI commands run the same way, after a build:

```bash
pnpm openauto smoke http://127.0.0.1:3200          # checks a running server's tools and widgets
pnpm openauto oauth-smoke http://127.0.0.1:3200    # checks the demo sign-in flow
pnpm openauto pack validate @openautoforum/example-oem
pnpm openauto --help
```

While you change code, use the dev loop instead:

```bash
pnpm start             # builds, then serves http://127.0.0.1:3200/mcp
pnpm start --tunnel    # the same behind a public HTTPS URL for ChatGPT
pnpm dev               # rebuilds and restarts on every change
pnpm dev --tunnel      # the same, keeping one public URL and one sign-in secret across restarts
```

Both accept every `openauto start` option, for example `pnpm dev --pack ./path/to/pack/dist/index.js --port 3300`.

## Quick Tunnel limits

- **No SSE.** Quick Tunnels do not support server-sent events, so with `--tunnel` the server answers MCP requests with plain JSON responses.
- **The URL changes on every restart** of `pnpm start --tunnel`. Re-add the connector after restarting, or use `pnpm dev --tunnel`, which keeps one URL while it runs.
- **No uptime guarantee.** Quick Tunnels are for demos and development.
- **First-use download.** If `cloudflared` is not on your `PATH`, the CLI downloads it once from GitHub releases over HTTPS. The download is not checksum-verified. Install `cloudflared` yourself to skip it.

## Toolchain

- Node.js `>=24.0.0`
- pnpm `10.15.1`, via corepack: `corepack enable`
- TypeScript, ESM only, `.js` extensions on local imports
- Biome (tabs, single quotes, 120 columns), Vitest, Turborepo, Zod 4 (define the schema first, infer the type)

## Quality gates

```bash
pnpm install
pnpm build
pnpm typecheck
pnpm lint
pnpm format            # check; use pnpm format:fix to apply
pnpm test              # unit and integration tests, plus script tests
pnpm scan              # content scan (skipped with a notice unless you have the private denylist)
pnpm --filter @openautoforum/server test:browser   # widget browser tests (Playwright)
pnpm test:apps         # widget E2E through the ChatGPT and Claude host runtimes (sunpeak + Playwright)
```

`pnpm test:apps` runs the sunpeak widget end-to-end suite described in [Widget tests](#widget-tests). The full gate CI runs is `pnpm install && pnpm build && pnpm typecheck && pnpm lint && pnpm format && pnpm test && pnpm test:apps`.

The content scan checks for terms on a private denylist that only maintainers hold. Without it, `pnpm scan` and the hooks print a notice and pass; CI runs the full scan on pull requests from this repository, and the release job runs it again before publishing.

The browser suite needs Playwright browsers: `pnpm --filter @openautoforum/server exec playwright install`.

## Widget tests

The widget end-to-end tests use [sunpeak](https://sunpeak.ai). sunpeak is a dev dependency of the private workspace package `e2e/apps` (`@openautoforum/e2e-apps`, declared in [`e2e/apps/package.json`](../e2e/apps/package.json)), not of the root `package.json`; the root script `pnpm test:apps` runs it through Turborepo. The specs are in [`e2e/apps/tests`](../e2e/apps/tests).

`e2e/apps` is never published. It drives the real server through sunpeak's inspector, which replays the ChatGPT and Claude app runtimes locally: no accounts, no API credits. Every spec runs on both hosts. It starts `packages/cli/dist/bin.js` on port 3391 with a fixed test-only `JWT_SECRET` and signs a demo-customer token, so the signed-in tools run for real against the Kestrel Motors example pack.

```bash
pnpm exec playwright install chromium    # once, from e2e/apps (use --with-deps on a fresh Linux box)
pnpm test:apps                           # build first, then E2E (turbo builds the server for you)
pnpm test:apps:visual                    # compare against the committed baselines (see below)
```

Covered: the inventory search and listing-detail widgets, the `search_products` → `get_product_trims` → `compare_products` flow, customer vehicles, and the booking, update and cancellation wizards (light and dark themes, one pt-BR render, pack images load from `/pack-assets/`).

Visual baselines live in `e2e/apps/tests/__screenshots__` and are only valid when rendered in the Playwright container that CI uses, because fonts and anti-aliasing differ per platform. Do not generate them on your host. With Docker running:

```bash
pnpm test:apps:visual:docker             # check against the baselines in the container
pnpm test:apps:visual:docker --update    # regenerate them after an intentional UI change, then commit the PNGs
```

In CI the visual step is currently non-blocking (`continue-on-error: true` on the visual step of the `apps-visual` job), because the committed baselines were first generated on arm64 and CI runs x64, so the `apps-visual` job runs only on manual runs of the CI workflow; E2E stays blocking. The widget browser tests run Chromium on pull requests and WebKit on pushes to `main`; pushes to `main` run no other CI job, because pull requests already ran them on the merge result. To refresh the baselines from CI, run the CI workflow manually (Actions, CI, Run workflow) with `update_snapshots` ticked. It regenerates the baselines in the same container and uploads them as the `apps-visual-baselines` artifact; unzip it over `e2e/apps/tests/__screenshots__`, review the PNGs and commit them. A failing normal run also uploads `e2e/apps/test-results` (actual, expected and diff PNGs) as `apps-visual-report`. Once the x64 baselines are committed and the visual step is green, remove `continue-on-error`.

When you bump `@playwright/test` in `e2e/apps`, update the image tag in the `browser`, `apps-e2e` and `apps-visual` CI jobs to the same version and regenerate the baselines.

### Live ChatGPT smoke test

Run `pnpm test:apps:live` manually before releasing. The [Sunpeak live suite](https://sunpeak.ai/docs/testing/live) opens a visible Chromium window, refreshes a developer-mode plugin in ChatGPT, and sends a prompt in a new chat. The [live specs](../e2e/apps/live) cover inventory rendering and HTTPS images, a budget-filtered Strata search, a side-by-side trim comparison, and the registered vehicles and service actions for the signed-in demo account. The live command runs separately from the CI and release workflows. The Sunpeak patch in `patches/` adapts the runner to the current ChatGPT profile, plugin settings, and `@` mention picker.

1. Install dependencies and the Playwright browser from the repository root. Use a machine with a desktop session and a ChatGPT account with permission to create developer-mode plugins.

   ```bash
   pnpm install
   pnpm --filter @openautoforum/e2e-apps exec playwright install chromium
   ```

2. Start the demo server and keep this terminal open. The command builds the current checkout and serves its widget assets through a Cloudflare Quick Tunnel. Use only the fictional example pack for this public tunnel.

   ```bash
   pnpm start --tunnel --host 127.0.0.1 --port 3392 --pack @openautoforum/example-oem
   ```

3. Open `/health` on the printed tunnel origin and confirm that it returns `"status":"ok"`. In ChatGPT on the web, open **Plugins → + → Add custom MCP server** and enter the server's printed MCP URL, including `/mcp`. Name the plugin exactly **`openauto-live`**, choose **OAuth**, then create and install it. When prompted, connect with `avery.holloway@example.com` and any demo password. The registered-vehicles scenario uses Avery’s two demo vehicles. Each new Quick Tunnel gets a new URL. Point the plugin to the current URL or recreate it with the same name before rerunning the suite.

4. Run the suite in a second terminal from the repository root, and sign in to ChatGPT in the Playwright window if prompted. Use the same account and workspace where you created the plugin. Confirm that Playwright reports **4 passed**, then stop the demo server with Ctrl+C.

   ```bash
   pnpm test:apps:live
   ```

Sunpeak stores the browser session in the gitignored `e2e/apps/.auth/chatgpt.json`. If it expires, log in again in the visible test window or delete that session file and rerun. If the plugin refresh fails, check the plugin name and confirm that it points to the current tunnel. Run `pnpm test:apps:live --list` to check test discovery without signing in.

If Open Auto is already running on its default port with a tunnel, reuse it with `OPENAUTO_LIVE_MCP_URL=http://127.0.0.1:3200/mcp pnpm test:apps:live`. In ChatGPT, use the public tunnel URL for the connector.

To keep the Quick Tunnel URL while iterating, use `pnpm dev` in place of `pnpm start` in step 2. Keep that process open across rebuilds and test runs. To keep one URL across separate development sessions, use a [named Cloudflare Tunnel](https://developers.cloudflare.com/tunnel/get-started/) with a fixed hostname and pass its HTTPS origin via `--tunnel-url`.

If Cloudflare returns [error 1033](https://developers.cloudflare.com/support/troubleshooting/http-status-codes/cloudflare-1xxx-errors/error-1033/), check outbound connectivity on port 7844 or use an existing HTTPS tunnel that forwards to `http://127.0.0.1:3392`. For an existing tunnel, replace `--tunnel` in step 2 with `--tunnel-url https://your-tunnel.example` so Open Auto uses that origin for OAuth and widget assets.

### Dependency updates

Dependabot (`.github/dependabot.yml`) opens weekly PRs for npm, GitHub Actions and the Dockerfile base image, plus security updates when advisories land. npm minor and patch updates are grouped into one PR; `@playwright/test` gets its own PR, and other majors arrive as individual PRs.

Majors of `@types/node` and the Docker `node` image are ignored, so Dependabot does not propose them as version updates (security updates still come through): move to the next Node LTS by hand (`engines`, CI, Dockerfile, `@types/node`).

Keep `@babel/core` on 7.x in `packages/server`: React Compiler 1.0 (`babel-plugin-react-compiler`) silently skips components under Babel 8, and the build still passes. Dependabot is not told to ignore it, so close a Babel 8 PR until the compiler supports Babel 8.

## Packages

| Package | Purpose |
| --- | --- |
| `@openautoforum/standards` | Zod schemas and operation contracts shared by every package (the published language). |
| `@openautoforum/brand-pack` | Brand pack config schema, provider interfaces, `defineBrandPack`, `fromData`, `loadBrandPack`. |
| `@openautoforum/server` | MCP server, mock OAuth, tools and widgets for the active pack; `@openautoforum/server/conformance` test suite. |
| `@openautoforum/cli` | The `openauto` command: `start`, `pack validate`, `smoke`, `oauth-smoke`. |
| `@openautoforum/example-oem` | Fictional demo brand pack, used as the default and as a template. |

## Self-hosting with Docker

```bash
docker build -t openauto .
docker run -p 3200:3200 -e BASE_URL=https://demo.your-host.example -e JWT_SECRET=$(openssl rand -hex 32) openauto
```

The image runs as the unprivileged `node` user and binds `0.0.0.0` inside the container. Configure it with environment variables: `PORT` (default 3200), `PACK` (default `@openautoforum/example-oem`), `BASE_URL` (the public URL used for OAuth and widgets; it cannot be combined with `--tunnel`), `JWT_SECRET` and, optionally, `OPEN_AUTO_LOCALE`, `OPEN_AUTO_MODULES` and `DEALER_SEARCH_SCOPE`. `start` refuses a non-loopback `BASE_URL` without `JWT_SECRET`, because the built-in demo secret is public; keep the secret stable across restarts so connector sign-ins survive. Outside Docker, `OPENAUTO_HOST` sets the bind address (same as `--host`). To try it locally:

```bash
docker run -p 127.0.0.1:3200:3200 -e BASE_URL=http://localhost:3200 openauto
node packages/cli/dist/bin.js smoke http://localhost:3200
```

Put a TLS-terminating reverse proxy in front of it for anything public. The proxy must forward the public Host (for example nginx `proxy_set_header Host $host;`): `/mcp` only accepts the `BASE_URL` host and localhost names and answers anything else with 403.

## Commits

Use [Conventional Commits](https://www.conventionalcommits.org/) with the package as scope, in English and imperative mood, for example `feat(brand-pack): add loader` or `fix(cli): handle a busy port`. One logical change per commit.

`pnpm install` sets `git config core.hooksPath .githooks` in your clone. The `pre-commit` and `commit-msg` hooks run the content scan on staged content and commit messages; they pass with a notice when you have no denylist. Do not bypass them with `--no-verify`. To opt out, run `git config --unset core.hooksPath`.

## Changesets

Every change to a public package needs a changeset:

```bash
pnpm changeset
```

The five public packages (`@openautoforum/standards`, `@openautoforum/brand-pack`, `@openautoforum/server`, `@openautoforum/example-oem`, `@openautoforum/cli`) are versioned together.

## Content hygiene

Never commit real customer or dealer data, or credentials. Demo data must be clearly fictional: use `@example.com` email addresses, invented names and invented dealers. CI runs the content scan; the hooks run it locally for maintainers who hold the denylist.

## Dependencies and notices

After changing production dependencies, regenerate the notices with `pnpm notices` and commit `THIRD_PARTY_NOTICES.md`. Each published package ships its own copy of `LICENSE` and `NOTICE`; keep them identical to the root files (`pnpm test:scripts` checks this).

## Brand packs

See [create-a-pack.md](create-a-pack.md). Run the conformance suite against any pack you add.

## Local registry

To build packs against unpublished changes (for example in a separate repository), run a local Verdaccio and publish the 5 public packages to it:

```bash
pnpm registry:local   # starts Verdaccio 6.11.1 on http://localhost:4873 in the background; idempotent
pnpm publish:local    # builds and publishes @openautoforum/*@0.0.0-local.<shortsha>[.<epoch>] under the `local` dist-tag
```

Storage persists in `~/.openauto/verdaccio` (log: `verdaccio.log`). The version gets an epoch suffix when the working tree is dirty. `package.json` files are restored afterwards and the script fails if `git status --porcelain` changed. Consumers set `@openautoforum:registry=http://localhost:4873` and depend on `@openautoforum/<name>@local`. Verdaccio 6.11 needs Node 24 or newer. Nothing is ever published to npm by these scripts.
