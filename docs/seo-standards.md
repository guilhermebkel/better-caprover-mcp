# Landing page standards (SEO, GEO and performance)

The landing page is `site/`: static files with no build step, published by the release (ADR 0017). `pnpm check:seo`, `pnpm check:landmarks`, `pnpm check:budgets` and `pnpm perf` enforce the rules below. `pnpm check` runs them, and the CI `quality` and `perf` jobs run them too. A rule a script can read is checked by the script; the rest is review.

## Pages

- One `h1`. A title of 10 to 65 characters and a description of 70 to 175 characters.
- `canonical` and `og:url` are equal, absolute, and on the domain in `site/CNAME`. The page has no `noindex`.
- The text is in the HTML the server sends: a script does not insert it. The `main` element has at least 300 words.
- A visible `<time datetime="YYYY-MM-DD">` shows when the page last changed.
- Open Graph and Twitter card tags are complete. `og:image` is a 1200 by 630 PNG in `site/`, with its width, height and alt text.
- A link that opens a new tab has `rel="noopener"`.

## Structured data

- JSON-LD has WebSite, Person, SoftwareApplication, WebPage and FAQPage. Each `@id` is unique, and each reference points at a node on the same page.
- The SoftwareApplication's author links to the Person.
- Every FAQ question is visible on the page with the same text.

## Crawlers

- `robots.txt` allows search crawlers and AI crawlers. A `Disallow: /` for any of them, or for `*`, fails `check:seo`. Blocking one is a new decision, with its own ADR.
- `sitemap.xml` lists each page once, and `robots.txt` names it.
- `llms.txt` starts with a title. A link to the own domain must reach a file in `site/`; external links are not resolved.
- `llms.txt`, `index.html` and the JSON-LD say the same thing. Change one, change the others in the same pull request.

## Landmarks

- The skip link is the first focusable element of the body and jumps to an element of the page.
- One `main`, one `header` and one `footer`. Each `section` has `aria-labelledby` pointing at an id of the page.
- Each `img` has an `alt` attribute (empty for a decorative picture).

## Performance

- Lighthouse on `/`, mobile and desktop, median of three runs: performance at least 0.9, accessibility 1, best practices at least 0.95, SEO at least 0.95. On mobile: largest contentful paint at most 2000 ms, cumulative layout shift at most 0.02, total blocking time at most 300 ms.
- Gzipped size budgets (`pnpm check:budgets`): HTML 19 KiB, CSS 7 KiB, JavaScript 2.5 KiB, images 7.5 KiB. The owner's tag loader is outside the budgets.
- Fonts are self-hosted in `site/fonts/`: woff2 first, a Latin subset with `unicode-range`, `font-display`, and the OFL licence files beside them. The page makes no request to a font host.

## Changing a rule or a budget

A threshold or a budget only changes with a line in `docs/adr/0018-landing-page-checks-budgets-and-self-hosted-fonts.md` saying why and the new value. A Lighthouse threshold is not lowered to pass a change; the page is fixed instead.
