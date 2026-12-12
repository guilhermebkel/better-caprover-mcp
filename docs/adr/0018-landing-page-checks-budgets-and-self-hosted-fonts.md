# 0018. The landing page has checks, budgets and self-hosted fonts

Status: accepted

## Context

The landing page in `site/` is a static page with no build step, published by the release (ADR 0017). Nothing checked it: a change could add a third-party font request, push the page's CSS or JavaScript past what a visitor should download, drop the skip link, or break the metadata that search engines and AI assistants read, and no check would fail. The owner's other sites already run the same kind of checks, and the owner asked for the same rules here.

## Decision

- `pnpm perf` (`scripts/perf.mjs`) serves `site/` on port 3114 and runs Lighthouse on `/`, on mobile and desktop, three runs per profile, checking the median of each number. The thresholds are performance 0.9, accessibility 1, best practices 0.95 and SEO 0.95; on the phone profile, largest contentful paint at most 2000 ms, cumulative layout shift at most 0.02 and total blocking time at most 300 ms. The owner's tag loader (`static.guilherr.me`) is blocked during the runs, as it is outside this repository.
- `pnpm check:budgets` (`scripts/check-budgets.mjs`) measures the gzipped size of the page: the HTML without its inline CSS and JavaScript (19 KiB), the CSS (7 KiB), the JavaScript that modern browsers load (2.5 KiB) and the icons and images the page loads (7.5 KiB). Every `@font-face` loads woff2 first, names a `unicode-range` and sets `font-display`.
- `pnpm check:seo` (`scripts/check-seo.mjs`) and `pnpm check:landmarks` (`scripts/check-landmarks.mjs`) check the head, the structured data, the crawlers' file, the sitemap, `llms.txt`, the skip link and the regions. The rules are in `docs/seo-standards.md`.
- The fonts (Geist and Geist Mono, Latin subset) are served from `site/fonts/`, with their licence (SIL Open Font License 1.1). The Google Fonts request is removed.
- `pnpm check` runs all of them, and the `quality` and `perf` jobs of `.github/workflows/ci.yml` run them.

## Consequences

- When these rules were set, on an idle machine, the page measured mobile performance 1.00, accessibility 1, best practices 1 and SEO 1, with largest contentful paint 828 ms, cumulative layout shift 0.0004 and total blocking time 45 ms; desktop was 1.00 on all four, with largest contentful paint 236 ms. A run on a busy machine (two CPUs shared with other tests) measured total blocking time above 1500 ms and failed; the check is meant for an idle runner, and a failing run is re-run, not relaxed.
- A budget is the size the page has plus a short margin. A raise needs a line in this file saying why and the new value. A change the budget cannot take is reported, not relaxed.
- A Lighthouse threshold is never lowered to pass a change; the page is fixed instead.
- A crawler block (a `Disallow` of `/` for a search or AI crawler) fails `check:seo`. Blocking one is a new decision and a new ADR.
- Updating the font files means copying them again from the `@fontsource` package with the same subset; the package is not a dependency of the repository.
