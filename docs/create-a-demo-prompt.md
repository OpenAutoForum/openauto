<a href="../README.md"><picture><source media="(prefers-color-scheme: dark)" srcset="../.github/assets/brand/logo-white.svg"><img src="../.github/assets/brand/logo-black.svg" alt="Open Auto" width="160"></picture></a>

# Create a demo with your coding agent

Copy the prompt below into a coding agent that can edit files and run commands (Claude Code, Codex, Cursor and similar), in an **empty directory**. Fill in the "My demo" section first. The agent builds a brand pack, checks it with `openauto pack validate` and the conformance suite, runs it, and smoke-tests it. You end up with a server you can connect to ChatGPT.

You need Node.js 24 or newer. Docker is optional (step 8).

For a hand-written walkthrough of the same pieces, see [create-a-pack.md](create-a-pack.md).

## The prompt

````markdown
You are creating an Open Auto brand pack. A brand pack is an npm package that turns the Open Auto MCP server
(service scheduling, vehicle inventory search and product comparison for automotive retail, as MCP tools and
widgets) into a demo for one brand. Work in the current directory, which is empty.

## My demo

- Brand name: <e.g. Northwind Motors>
- Kind: <oem (one make) | retailer (several makes)>
- Market: <country, currency, language(s) among en / es / pt, distance unit mi or km, IANA timezone>
- Modules: <any of serviceScheduler, inventory, productComparison>
- Data: <invent fictional data | use the files or URLs I give here: ...>
- Package name: <e.g. @my-scope/northwind-pack>
- Registry: <npm | a local registry URL such as http://localhost:4873>

## Rules

- The installed packages are the source of truth. Read them before writing code:
  - `node_modules/@openautoforum/brand-pack`: `README.md`, then the type declarations in `dist/` for
    `BrandPackConfigInput`, `BrandPackConfigSchema`, `PackData`, `fromData` and the provider interfaces.
  - `node_modules/@openautoforum/server/README.md` for the conformance suite (`@openautoforum/server/conformance`).
  - `node_modules/@openautoforum/cli/README.md` and `npx openauto --help` for the commands.
  - The guide https://github.com/OpenAutoForum/openauto/blob/main/docs/create-a-pack.md, if you can reach it.
  - A complete working pack to copy from: install `@openautoforum/example-oem` as a dev dependency and read
    `node_modules/@openautoforum/example-oem/dist` (config, data files, `assets/`).
  Never guess a field name: if the types do not have it, it does not exist.
- People and their records are always invented: customer and advisor names, emails on reserved domains
  (`@example.com`, `@example.org`), phone numbers in a fictional range (555-01xx in the US), addresses, VINs.
  Never use real customer data. Use a real brand's name, logo or dealer list only if I said I may.
- Dealer ids are exactly 5 characters and VINs exactly 17. Keep STAR field names exact (`opCodeID`, `uom`,
  `serviceOperations`, `appointmentId`). Count VIN characters in code (a test or a script), not by eye.
- Do not publish to any registry, do not push to any remote, and never write secrets into files.
- Stop and ask me only if my answers above leave something you cannot reasonably decide.

## Steps

1. Scaffold the package.
   - `package.json`: `"type": "module"`, `"engines": { "node": ">=24.0.0" }`, an `exports` map whose `.` entry
     points at `./dist/index.js` (types `./dist/index.d.ts`), `"files": ["dist", "assets"]`, scripts `build`
     (`tsc -p tsconfig.build.json`), `typecheck` (`tsc --noEmit`) and `test` (`vitest run`).
   - Dependencies: `@openautoforum/brand-pack`, `@openautoforum/cli` (it runs the server, so it must be a runtime
     dependency) and `zod` (a peer dependency of brand-pack). Dev dependencies: `@openautoforum/server`,
     `@openautoforum/standards`, `@openautoforum/example-oem`, `typescript`, `@types/node` (major 24) and `vitest` at the
     version range `@openautoforum/server` declares in its `peerDependencies` (check with `npm view` or its
     `package.json`).
   - If Registry is a URL: create `.npmrc` with the single line `@openautoforum:registry=<that URL>` and depend on
     the `local` dist-tag (`"@openautoforum/brand-pack": "local"`, the same for the others). Otherwise use the latest
     published versions.
   - `tsconfig.json`: `target` ES2022, `module` and `moduleResolution` Node16, `strict`, `declaration`,
     `skipLibCheck`, `noEmitOnError`, `rootDir` `src`, `outDir` `dist`. `tsconfig.build.json` extends it and excludes
     `src/**/*.test.ts`. Use `.js` extensions in relative imports.
   - Install the dependencies.
2. Write the pack.
   - `src/pack.ts`: `export default defineBrandPack({ apiVersion: 1, config, providers, assetsDir })` with the
     config from my answers (id, name, kind, modules, locales, defaultLocale, market, notices, server, theme)
     and `providers: fromData({ ... }, { defaultLocale })`. Set `assetsDir` to the `assets` directory
     (`fileURLToPath(new URL('../assets', import.meta.url))`).
   - `src/index.ts`: `export { default } from './pack.js';`.
   - Notices must say the demo data is invented. Set all four notice keys (`oauth`, `widget`, `inventory`,
     `simulatedInventory`) in every locale you declare.
   - `assets/logo.svg`: a simple original SVG logo, referenced as `/pack-assets/logo.svg`.
3. Write the data in `src/data/*.ts`, typed with the brand-pack types, enough for every enabled module to
   show something useful:
   - Always: 3 or more dealers, with addresses and coordinates in the market's country.
   - serviceScheduler: 3 or more customers, each owning at least one vehicle.
   - inventory: 20 or more vehicles spread across the dealers, with prices in the market's currency.
   - productComparison: 3 or more models in the catalog, each with versions and features.
   - serviceScheduler also needs services, advisors and transport options. Without them `fromData` uses
     built-in defaults: English, Spanish and Portuguese text, with prices in plain numbers. Pass your own
     `services`, `advisors` and `transportOptions` to `fromData` when the prices should fit the market's currency.
     Built-in translations are applied by id, even to your own data: services with `opCodeID` `SVC-001` to
     `SVC-008` and transport options with code `own-ride`, `loaner`, `shuttle` or `valet` get the built-in
     Spanish and Portuguese text. Give custom services your own `opCodeID`s.
   - Images: reference your own files under `/pack-assets/` or https URLs. Add each https origin to
     `imageOrigins` in the config.
   - Outside the US, set `supportedCities` to your dealers' cities and check that `search_dealers` finds them
     by city (the conformance suite and the smoke test do not cover search by city).
   - Fictional phone numbers outside the US: use the country code with an obviously fake local number
     (for example `+52 55 5555 0101`).
4. Build with `npm run build` (or the pnpm equivalent). It must exit 0 before you go on: `pack validate` only
   checks the config, so it can pass on a package that does not compile.
5. Validate with `npx openauto pack validate ./dist/index.js`. Fix the config until it prints a check mark.
6. Run the conformance suite. Create `src/conformance.test.ts`:
   ```ts
   import { describeConformance } from '@openautoforum/server/conformance';
   import pack from './index.js';

   describeConformance('<pack id>', pack);
   ```
   Run `npm test` and fix the data, not the test, until it is green. A wrong dealer id or VIN length shows up
   here.
7. Run it and smoke-test it.
   - In the background: `npx openauto start --pack ./dist/index.js --port 3200`.
   - Then `npx openauto smoke http://127.0.0.1:3200` and `npx openauto oauth-smoke http://127.0.0.1:3200`.
     Both must pass.
   - Stop the server afterwards.
8. Optional, only if Docker is available and Registry is `npm` (skip this step with a local registry: the
   build container cannot reach it portably). Write a `Dockerfile` with a build stage (`node:24-alpine`,
   install, build, then `npm prune --omit=dev`) and a runtime stage that copies `package.json`, `node_modules`,
   `dist` and `assets`, runs as `USER node`, sets `EXPOSE 3200`, and starts with
   `CMD ["node", "node_modules/@openautoforum/cli/dist/bin.js", "start", "--pack", "./dist/index.js", "--host", "0.0.0.0"]`.
   Build it, run it with `-p 3200:3200 -e JWT_SECRET=<random>`, and run both smoke tests again.
9. Add scripts `start` (`openauto start --pack ./dist/index.js`) and `dev` (build, then start; rebuild on
   change if you can do it simply) so `npm start -- --tunnel` works. Write `README.md`: what the demo is,
   which data is invented, the commands to build, test and run, and how to expose it to ChatGPT
   (`npm start -- --tunnel` prints a public MCP URL and the demo accounts).
10. Report: the files you created, the commands that passed, the demo sign-in accounts, and anything you could
    not finish.

You are done when `pack validate` prints a check mark, the conformance suite is green, and both smoke tests
pass.
````

## Before the packages are on npm

Maintainers can try the prompt against unpublished changes. In a checkout of this repository, start the local registry and publish to it:

```bash
pnpm registry:local
pnpm publish:local
```

Then set `Registry: http://localhost:4873` in the prompt.
