# Releases

Pushing a `v*` tag publishes to npm after one approval, then creates the GitHub release.

Before 1.0, use a patch for compatible changes and a minor for new features or breaking changes. Prerelease versions are rejected.

## Release

1. On a branch from current `main`, set the version without creating a tag:

   ```sh
   npm version <new> --no-git-tag-version
   ```

2. List what was merged since the last release:

   ```sh
   gh api repos/woostack-labs/pi-subagents/releases/generate-notes -f tag_name=v<new> -f target_commitish=main -f previous_tag_name=v<last> --jq .body
   ```

3. Add a `## [<new>]` section to `CHANGELOG.md` by hand, including anything under `## [Unreleased]`. Say what changed for users, which Pi versions work, and any steps to take. Don't list commits or pull requests, because GitHub adds that list to the release page. Leave older sections as they are.
4. Run the checks, then open a pull request and merge it once CI passes:

   ```sh
   npm run check
   npm run release:check
   npm run test:package
   ```

5. Tag the merged commit and push the tag:

   ```sh
   git tag -a v<new> -m "Release v<new>"
   git push origin v<new>
   ```

6. Approve the `npm` deployment in the **Release** workflow run.
7. Check `npm view @howarewoo/pi-subagents version` and the GitHub release, then install it in Pi and run `/subagent-profiles`.

If you change the oldest or tested Pi version, update [installation.md](installation.md) too.

## Fix a bad release

Never move a tag or reuse a version.

- **It failed before publishing to npm.** If the cause is outside the code, fix it and rerun the workflow. If the code has to change, release a new version.
- **npm published, but the GitHub release failed.** Rerun the failed jobs, or run **Release** by hand on the same tag. It skips npm if the published package is identical, and stops if it isn't.
- **The build files have expired.** They are kept for 7 days. Rerun the whole workflow on the same tag.
- **The published package is broken.** Release a fixed version, then run `npm deprecate @howarewoo/pi-subagents@<bad> "<what to install instead>"`. Don't unpublish. Until the fix is out, people can [install the previous version](installation.md#pin-a-version-or-go-back).

## Settings the release needs

The workflow signs in to npm through GitHub, so there is no npm token to store or renew.

- **npm**, under the package's Settings → Trusted publishing: organization `woostack-labs`, repository `pi-subagents`, workflow `release.yml`, environment `npm`.
- **npm**, under Settings → Publishing access: require two-factor authentication and disallow tokens. Revoke any publish tokens you no longer use. A leaked token could otherwise publish without the approval below.
- **GitHub environment `npm`**: a required reviewer, and only `v*` tags can deploy. Without these, a tag publishes with no approval.
- **GitHub branch protection on `main`**: both CI checks, `check (22.19.0)` and `check (24)`, are required.
- **GitHub rulesets**: only maintainers can create or delete `v*` tags.
