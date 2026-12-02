# Releasing

A release publishes the npm package `better-caprover-mcp`, the GitHub Release and the image `ghcr.io/guilhermebkel/better-caprover-mcp` from one commit. It is started by hand (ADR 0012). The workflow is `.github/workflows/release.yml`.

## One time

1. Publish the first version by hand, because npm trusted publishing can be set only for a package that exists: on `main`, after `pnpm check`, run `npm publish --access public` (version `0.1.0`: set it in `package.json` first).
2. On npmjs.com, open the package, "Settings", "Trusted publisher", and add GitHub Actions: repository `guilhermebkel/better-caprover-mcp`, workflow `release.yml`. There is no npm token to store.
3. The image needs no secret: the workflow pushes it with the `GITHUB_TOKEN`. After the first push, open the package page on GitHub and make it public, so `docker run` works without login.
4. If `main` is protected, let `github-actions[bot]` push the release commit and the tag.

## Each release

1. Actions, Release, "Run workflow" on `main`. Choose `patch`, `minor` or `major`; `none` releases the current version as is (use it for the first release after step 1 above, so only the tag, the GitHub Release and the image are made).
2. The workflow bumps `package.json`, sets the version and the date on the landing page (`scripts/site-version.mjs`), requires a green CI on the commit (`ci-green`), builds the package, commits `release: vX.Y.Z [skip ci]` with `package.json` and `site/`, tags `vX.Y.Z`, pushes both, publishes to npm with provenance and creates the GitHub Release with generated notes.
3. The `pages` job then publishes the landing page from the tag `vX.Y.Z` (GitHub Pages, environment `github-pages`), so the site shows the released version. A push that changes only `site/` is not published; the next release publishes it (ADR 0017).
4. The `image` job builds from the tag and pushes a `linux/amd64` image tagged with the version and `latest`.
5. Run the smoke test against the published artifacts: `pnpm smoke -- npx -y better-caprover-mcp` and `pnpm smoke -- docker run -i --rm ghcr.io/guilhermebkel/better-caprover-mcp:latest`.

If a run fails after the tag is pushed, run it again with `none`: it sees the tag, skips the commit and the push, skips `npm publish` when the version is on npm already, and skips a GitHub Release that exists.

A bad release is not deleted: release the next patch. `npm deprecate` marks the bad one.

## Branch images

A push to any branch except `main` publishes that branch as an image, `ghcr.io/guilhermebkel/better-caprover-mcp:<branch>`, so a change can run on a real CapRover before it is merged. The workflow is `.github/workflows/preview.yml`.

- The tag is the branch name made safe for Docker: lower case, `/` and other characters become `-` (`feat/x` is `feat-x`). It is built from the same `Dockerfile` and for the same platforms as a release; only the tag differs, so `latest` and the version tags are never written.
- When the branch has an open pull request, the workflow comments the image on it and updates that comment on every push.
- Deleting the branch deletes its tag. GHCR keeps the last tagged version of a package, so the workflow warns instead of failing then.
- Actions, Branch image, "Run workflow" builds or removes the image of a branch by hand (`deploy` or `delete`).
- The image has the same package visibility as the release image (step 3 of "One time").
- To try a branch on a CapRover: deploy the image to an app with "Deploy via ImageName" and set the environment variables of the HTTP mode (`docs/product/remote-http.md`).

## What the checks guard

- `pnpm check:pack`: the package holds only `dist/`, `package.json`, `LICENSE` and `README.md`, is under 5 MB, and npm did not correct the manifest.
- `pnpm check:licenses`: every package that the bundle reads has an allowed license. The dependencies are `devDependencies` bundled into `dist/main.js`, so the check follows what the bundler read and not the `dependencies` field.
