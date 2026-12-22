# Changesets

Run `pnpm changeset` to describe a change to a public package. The five public packages
(`@openautoforum/standards`, `@openautoforum/brand-pack`, `@openautoforum/server`, `@openautoforum/example-oem`, `@openautoforum/cli`)
are independently versioned. Select only packages you changed. Changesets adds patch releases for
dependents with exact workspace dependencies. For example, a CLI minor only releases the CLI.
A server patch also releases a CLI patch so new installations pick up the fix.

## Release a version

1. Run `pnpm changeset` on your feature branch. Commit the generated Markdown file with your change and merge the feature PR as usual.
2. After each push to `main` with pending changesets, **Version PR** creates or refreshes one signed PR from `changeset-release/main`. Changesets computes the version and changelogs. Avoid editing this branch by hand.
3. After the version PR passes CI, **Release** reproduces the proposed tree from trusted `main`, publishes the changed packages under `beta`, verifies their integrity and tests MCP and OAuth in a clean installation. Wait for the successful Release run for the latest PR revision. Try `npx @openautoforum/cli@beta start`.
4. **Approving and merging the version PR authorizes stable publication.** Use squash merge. The push to `main` starts Release automatically. It reads the beta run ID from npm, checks the successful workflow, attempt, versions and complete Git tree, publishes each affected package to `latest`, runs smoke tests and creates a GitHub release per package (for example `@openautoforum/cli@0.3.0`) with its own changelog. The original `v0.2.0` tag remains the baseline. Creating a GitHub release by hand does not publish to npm.

Only use beta tags listed in the current Release run. Other packages keep their existing tags.
CI installs the exact combination of new and unchanged versions in a clean directory. A change
to the stable baseline or a mismatch between beta runs blocks promotion. Registry writes are
sequential, so a failure can leave a partial release. Retry the original run before starting another release.
Existing tarballs must match the expected integrity.

To change a beta, merge a fix with a changeset into `main` and wait for the refreshed PR. To recover a failed release, rerun the original workflow after checking npm propagation. Never move `latest` directly to a prerelease.

## Maintainer setup

The private GitHub App is installed on this repository with contents and pull requests write permissions. Its OIDC trust is limited to the Version PR workflow on `main`. Store the public client ID as `VERSION_APP_CLIENT_ID`. The App only writes the version branch and PR. The separate Release workflow uses npm trusted publishing in `npm-production`. Both workflows require `RELEASE_ENABLED=true`.
