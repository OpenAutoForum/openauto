# Changesets

Run `pnpm changeset` to describe a change to a public package. The five public packages
(`@openautoforum/standards`, `@openautoforum/brand-pack`, `@openautoforum/server`, `@openautoforum/example-oem`, `@openautoforum/cli`)
are a `fixed` group: they always share a single version.

## Test a release candidate

1. Start a clean branch named `changeset-release/main` at the current `main` in this repository.
2. Run `pnpm install --frozen-lockfile` and `pnpm changeset version`. Commit only the generated version changes, push the branch and open a PR against `main`.
3. After CI succeeds, the Release workflow regenerates those changes from trusted `main` and compares the complete Git tree with the open PR. It never checks out code from the PR. If the trees differ, regenerate the version PR from the current base.
4. Wait for the Release workflow to finish. It publishes all five packages under `beta`, verifies their integrity and runs MCP and OAuth smoke tests in an empty project. Try `npx @openautoforum/cli@beta start`. Record the Release run ID from the Actions URL.
5. Merge the tested version PR. Run Release manually from `main` with that beta run ID. A changed tree, an unsuccessful run or a different beta on any package blocks the stable release. Never move `latest` directly to a prerelease version.

The same workflow and GitHub environment handle both channels via npm trusted publishing. If npm is still processing an upload, wait for propagation before retrying. A stable retry skips an existing version only if its integrity matches. Rerunning a beta generates a new prerelease version.
