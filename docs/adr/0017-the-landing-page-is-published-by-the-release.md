# The landing page is published by the release workflow

The landing page in `site/` was published by its own workflow, `pages.yml`, on every push to `main` that touched `site/`. The release then started that workflow by hand, because a push made with the workflow token does not start other workflows. The release now publishes the page itself, in a job `pages` of `release.yml` that runs after the release job and checks out the tag `vX.Y.Z`. The page therefore always shows the version that was released, and there is one workflow that publishes.

## Considered options

- Keep `pages.yml` and start it with `gh workflow run` after the release: rejected. It is a second workflow for one step, and the release still had to name it.
- Keep `pages.yml` on pushes to `site/` and let the release publish the page too: rejected. The same page would be published from two places, and a push to `site/` would show a version that has no release.

## Consequences

- A push that changes only `site/` is not published. The next release (`patch`, `minor` or `major`) publishes it; `none` publishes the page as the existing tag has it.
- The landing page is published from the tag, not from `main`, so what the site shows is the release commit.
- A failed release skips the page with the rest; running it again with `none` publishes the page.
