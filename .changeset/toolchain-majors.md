---
"@openautoforum/server": minor
---

Upgrade the build and test toolchain: vite 8 (Rolldown/Oxc), `@vitejs/plugin-react` 6, vitest 5, esbuild 0.28 and React Compiler 1.0 (`babel-plugin-react-compiler` via `@rolldown/plugin-babel`).

Migration notes for pack authors:

- The `@openautoforum/server/conformance` export now peers on `vitest@^5`. Update the `vitest` dev dependency of your pack's conformance setup to `^5`.
- vitest 5 no longer depends on `vite` directly; it is a required peer. npm, Bun and Deno install it automatically, and so does pnpm with its default `auto-install-peers=true`. With Yarn, or pnpm with `auto-install-peers=false`, add `vite` (`^6.4.0 || ^7 || ^8`) as a dev dependency.
- vitest 5 enables `clearMocks` by default and no longer looks up config files from parent directories; see the [vitest 5 migration guide](https://vitest.dev/guide/migration) if your pack has its own tests besides conformance.
