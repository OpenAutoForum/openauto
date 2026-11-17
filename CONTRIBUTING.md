<a href="README.md"><picture><source media="(prefers-color-scheme: dark)" srcset=".github/assets/brand/logo-white.svg"><img src=".github/assets/brand/logo-black.svg" alt="Open Auto" width="160"></picture></a>

# Contributing to Open Auto

Thanks for helping. Open Auto is maintained by Open Auto Forum and Open Auto contributors.

## Toolchain

- Node.js `>=22.13.0`
- pnpm `10.15.1`, via corepack: `corepack enable`
- TypeScript, ESM only, `.js` extensions on local imports
- Biome (tabs, single quotes, 120 columns), Vitest, Turborepo, Zod 4 (define the schema first, infer the type)

## Commands

```bash
pnpm install
pnpm build
pnpm typecheck
pnpm lint
pnpm format            # check; use pnpm format:fix to apply
pnpm test
pnpm scan              # content scan (skipped with a notice unless you have the private denylist)
pnpm --filter @openauto/server test:browser   # widget browser tests (Playwright)
pnpm test:apps         # widget E2E through the ChatGPT and Claude host runtimes (sunpeak + Playwright)
```

Run the same gate CI runs before you open a pull request: `pnpm install && pnpm build && pnpm typecheck && pnpm lint && pnpm format && pnpm test && pnpm test:apps`.

The content scan checks for terms on a private denylist that only maintainers hold. Without it, `pnpm scan` and the hooks print a notice and pass; CI runs the full scan on pull requests from this repository, and the release job runs it again before publishing.

The browser suite needs Playwright browsers: `pnpm --filter @openauto/server exec playwright install`.

## Widget tests

`e2e/apps` (`@openauto/e2e-apps`, private, never published) drives the real server through [sunpeak](https://sunpeak.ai)'s inspector, which replays the ChatGPT and Claude app runtimes locally: no accounts, no API credits. Every spec runs on both hosts. It starts `packages/cli/dist/bin.js` on port 3391 with a fixed test-only `JWT_SECRET` and signs a demo-customer token, so the signed-in tools run for real against the Kestrel Motors example pack.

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

When you bump `@playwright/test` in `e2e/apps`, update the image tag in the `browser`, `apps-e2e` and `apps-visual` CI jobs to the same version and regenerate the baselines. Evals and tests against live ChatGPT or Claude are future work and are not part of the release gate.

## Commits

Use [Conventional Commits](https://www.conventionalcommits.org/) with the package as scope, in English and imperative mood, for example `feat(brand-pack): add loader` or `fix(cli): handle a busy port`. One logical change per commit.

`pnpm install` sets `git config core.hooksPath .githooks` in your clone. The `pre-commit` and `commit-msg` hooks run the content scan on staged content and commit messages; they pass with a notice when you have no denylist. Do not bypass them with `--no-verify`. To opt out, run `git config --unset core.hooksPath`.

## Changesets

Every change to a public package needs a changeset:

```bash
pnpm changeset
```

The five public packages (`@openauto/standards`, `@openauto/brand-pack`, `@openauto/server`, `@openauto/example-oem`, `@openauto/cli`) are versioned together.

## Content hygiene

Never commit real customer or dealer data, or credentials. Demo data must be clearly fictional: use `@example.com` email addresses, invented names and invented dealers. CI runs the content scan; the hooks run it locally for maintainers who hold the denylist.

## Dependencies and notices

After changing production dependencies, regenerate the notices with `pnpm notices` and commit `THIRD_PARTY_NOTICES.md`.

## Brand packs

See [docs/create-a-pack.md](docs/create-a-pack.md). Run the conformance suite against any pack you add.

## Local registry

To build packs against unpublished changes (for example in a separate repository), run a local Verdaccio and publish the 5 public packages to it:

```bash
pnpm registry:local   # starts Verdaccio 6.11.1 on http://localhost:4873 in the background; idempotent
pnpm publish:local    # builds and publishes @openauto/*@0.0.0-local.<shortsha>[.<epoch>] under the `local` dist-tag
```

Storage persists in `~/.openauto/verdaccio` (log: `verdaccio.log`). The version gets an epoch suffix when the working tree is dirty. `package.json` files are restored afterwards and the script fails if `git status --porcelain` changed. Consumers set `@openauto:registry=http://localhost:4873` and depend on `@openauto/<name>@local`. Verdaccio 6.11 needs Node 24 or newer. Nothing is ever published to npm by these scripts.

## License

By contributing, you agree that your contributions are licensed under the [Apache License, Version 2.0](LICENSE), the same license as the project. Each published package ships its own copy of `LICENSE` and `NOTICE`; keep them identical to the root files (`pnpm test:scripts` checks this).
