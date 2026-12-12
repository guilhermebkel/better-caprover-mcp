import { describe, expect, it } from "vitest";
import { checkImages, checkLandmarks, checkRegions, checkSections, checkSkipLink } from "./check-landmarks.mjs";

const GOOD_PAGE = `<!doctype html><html lang="en"><body>
<a class="skip-link" href="#top">Skip to content</a>
<header class="nav"><a href="#top">Home</a></header>
<main id="top"><section aria-labelledby="intro-title"><h2 id="intro-title">Intro</h2><img src="/a.png" alt="A picture"></section></main>
<footer>Footer</footer>
</body></html>`;

describe("checkLandmarks()", () => {
  describe("a page with the skip link, one main, a header, a footer, labelled sections and alt text", () => {
    it("reports nothing", () => {
      expect(checkLandmarks(GOOD_PAGE)).toStrictEqual([]);
    });
  });
});

describe("checkSkipLink()", () => {
  describe("a skip link that is not the first focusable element", () => {
    it("names the first element", () => {
      const html = GOOD_PAGE.replace("<a class=\"skip-link\" href=\"#top\">Skip to content</a>", "<button>Menu</button><a class=\"skip-link\" href=\"#top\">Skip to content</a>");
      expect(checkSkipLink(html)).toStrictEqual(["skip link: the first focusable element must be a.skip-link to an element of the page"]);
    });
  });

  describe("a skip link to an id the page does not have", () => {
    it("names the missing id", () => {
      const html = GOOD_PAGE.replace("href=\"#top\">Skip", "href=\"#nowhere\">Skip");
      expect(checkSkipLink(html)).toStrictEqual(["skip link: #nowhere is not an element of the page"]);
    });
  });
});

describe("checkRegions()", () => {
  describe("two main elements", () => {
    it("asks for exactly one", () => {
      expect(checkRegions("<main></main><main></main><header></header><footer></footer>")).toStrictEqual(["main: exactly one main element"]);
    });
  });

  describe("no footer", () => {
    it("names the missing footer", () => {
      expect(checkRegions("<header></header><main></main>")).toStrictEqual(["footer: missing"]);
    });
  });
});

describe("checkSections()", () => {
  describe("a section that names a heading id that is not on the page", () => {
    it("names the id", () => {
      expect(checkSections("<section aria-labelledby=\"gone\"><h2 id=\"here\">A</h2></section>")).toStrictEqual([
        "section: aria-labelledby=\"gone\" is not an id of the page",
      ]);
    });
  });

  describe("a section with no aria-labelledby", () => {
    it("asks for one", () => {
      expect(checkSections("<section><h2>A</h2></section>")).toStrictEqual(["section: every section needs aria-labelledby"]);
    });
  });
});

describe("checkImages()", () => {
  describe("an image with no alt attribute", () => {
    it("names the image", () => {
      expect(checkImages("<img src=\"/a.png\">")).toStrictEqual(["img: an image has no alt attribute: <img src=\"/a.png\">"]);
    });
  });

  describe("an image with an empty alt for a decorative picture", () => {
    it("reports nothing", () => {
      expect(checkImages("<img src=\"/a.png\" alt=\"\">")).toStrictEqual([]);
    });
  });
});
