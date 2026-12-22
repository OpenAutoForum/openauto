# Changesets

Run `pnpm changeset` to describe a change to a public package. The five public packages
(`@openautoforum/standards`, `@openautoforum/brand-pack`, `@openautoforum/server`, `@openautoforum/example-oem`, `@openautoforum/cli`)
are a `fixed` group: they always share a single version.

## Release a version

1. Run `pnpm changeset` on your feature branch. Commit the generated Markdown file with your change and merge the feature PR as usual.
2. After each push to `main` with pending changesets, **Version PR** creates or refreshes one signed PR from `changeset-release/main`. Changesets computes the version and changelogs. Avoid editing this branch by hand.
3. After the version PR passes CI, **Release** reproduces the proposed tree from trusted `main`, publishes all five packages under `beta`, verifies their integrity and tests MCP and OAuth in a clean installation. Wait for the successful Release run for the latest PR revision. Try `npx @openautoforum/cli@beta start`.
4. **Approving and merging the version PR authorizes stable publication.** Use squash merge. The push to `main` starts Release automatically. It reads the beta run ID from npm, checks the successful workflow, attempt, version and complete Git tree for all five packages, publishes `latest`, runs smoke tests and creates the GitHub release.

To change a beta, merge a fix with a changeset into `main` and wait for the refreshed PR. To recover a failed release, rerun the original workflow after checking npm propagation. Never move `latest` directly to a prerelease.

## Maintainer setup

The private GitHub App is installed on this repository with contents and pull requests write permissions. Its OIDC trust is limited to the Version PR workflow on `main`. Store the public client ID as `VERSION_APP_CLIENT_ID`. The App only writes the version branch and PR. The separate Release workflow uses npm trusted publishing in `npm-production`. Both workflows require `RELEASE_ENABLED=true`.
