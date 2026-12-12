import { describe, expect, it } from "vitest";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { checkLlms, checkPage, checkRobots, checkSite, checkSitemap, readPngSize, readVisibleText } from "./check-seo.mjs";

const ORIGIN = "https://tool.example.com";
const SITE_FILES = new Set(["index.html", "about.html"]);
const WORDS = Array.from({ length: 320 }, () => "word").join(" ");
const QUESTION = "Is this the official tool?";

const buildPage = ({
  title = "A tool that reads and writes safely",
  description = "A tool for a server, read-only by default, with previews and tokens for every delete call made by an agent.",
  lang = "lang=\"en\"",
  h1 = "<h1>Tool</h1>",
  canonical = `${ORIGIN}/`,
  ogUrl = `${ORIGIN}/`,
  robots = "<meta name=\"robots\" content=\"index, follow\">",
  extraJsonLd = "",
  faqName = QUESTION,
  time = "<time datetime=\"2026-12-01\">December 1, 2026</time>",
  link = "<a href=\"https://example.com\" target=\"_blank\" rel=\"noopener\">Example</a>",
} = {}) => `<!doctype html>
<html ${lang}>
<head>
<title>${title}</title>
<meta name="description" content="${description}">
<link rel="canonical" href="${canonical}">
${robots}
<meta property="og:type" content="website">
<meta property="og:site_name" content="tool">
<meta property="og:url" content="${ogUrl}">
<meta property="og:title" content="${title}">
<meta property="og:description" content="${description}">
<meta property="og:image" content="${ORIGIN}/og.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="A share image">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${title}">
<meta name="twitter:description" content="${description}">
<meta name="twitter:image" content="${ORIGIN}/og.png">
<script type="application/ld+json">{"@context":"https://schema.org","@graph":[{"@type":"WebSite","@id":"${ORIGIN}/#website","url":"${ORIGIN}/","publisher":{"@id":"${ORIGIN}/#author"}},{"@type":"Person","@id":"${ORIGIN}/#author","name":"Author"},{"@type":"SoftwareApplication","@id":"${ORIGIN}/#app","author":{"@id":"${ORIGIN}/#author"}},{"@type":"WebPage","@id":"${ORIGIN}/#webpage","isPartOf":{"@id":"${ORIGIN}/#website"}},{"@type":"FAQPage","@id":"${ORIGIN}/#faq","mainEntity":[{"@type":"Question","name":"${faqName}"}]}]}</script>
${extraJsonLd}
</head>
<body>
<main>
${h1}
<h2>Guardrails</h2>
<p>${WORDS}</p>
<details><summary>${QUESTION}</summary><p>No.</p></details>
${time}
${link}
</main>
</body>
</html>`;

const PAGE_PROBLEMS = { html: buildPage(), route: "/", origin: ORIGIN };
const buildProblems = (options) => checkPage({ ...PAGE_PROBLEMS, html: buildPage(options) });

describe("checkPage()", () => {
  describe("a page that meets every rule", () => {
    it("passes a page that meets every rule", () => {
      expect(checkPage(PAGE_PROBLEMS)).toStrictEqual([]);
    });
  });

  describe("a title of 9 characters", () => {
    it("names the title length", () => {
      expect(buildProblems({ title: "Too short" })).toContain("title: 9 characters, expected 10-65");
    });
  });

  describe("a description of 69 characters", () => {
    it("names the short description", () => {
      expect(buildProblems({ description: "x".repeat(69) })).toContain("description: 69 characters, expected 70-175");
    });
  });

  describe("a description of 176 characters", () => {
    it("names the long description", () => {
      expect(buildProblems({ description: "x".repeat(176) })).toContain("description: 176 characters, expected 70-175");
    });
  });

  describe("two h1 elements", () => {
    it("asks for exactly one", () => {
      expect(buildProblems({ h1: "<h1>One</h1><h1>Two</h1>" })).toContain("h1: must be exactly one");
    });
  });

  describe("no lang on the html element", () => {
    it("names the missing language", () => {
      expect(buildProblems({ lang: "" })).toContain("html lang: missing");
    });
  });

  describe("a canonical on another domain", () => {
    it("names the expected canonical", () => {
      expect(buildProblems({ canonical: "https://other.example.com/" })).toContain(`canonical: must be one absolute URL, ${ORIGIN}/`);
    });
  });

  describe("an og:url that differs from the canonical", () => {
    it("asks for the same URL", () => {
      expect(buildProblems({ ogUrl: `${ORIGIN}/other` })).toContain("og:url: must equal the canonical URL");
    });
  });

  describe("a noindex robots meta", () => {
    it("refuses the page", () => {
      expect(buildProblems({ robots: "<meta name=\"robots\" content=\"noindex\">" })).toContain("robots: noindex is not allowed on this page");
    });
  });

  describe("two JSON-LD nodes with the same @id", () => {
    it("asks for unique ids", () => {
      const extra = `<script type="application/ld+json">{"@context":"https://schema.org","@type":"Thing","@id":"${ORIGIN}/#author"}</script>`;
      expect(buildProblems({ extraJsonLd: extra })).toContain("json-ld: every @id must be unique");
    });
  });

  describe("a FAQ question that is not visible on the page", () => {
    it("names the question", () => {
      expect(buildProblems({ faqName: "A question nobody sees?" })).toContain("json-ld: the FAQ question \"A question nobody sees?\" is not visible on the page");
    });
  });

  describe("a link to a new tab without noopener", () => {
    it("names the link", () => {
      const link = `<a href="https://example.com" target="_blank">Example</a>`;
      expect(buildProblems({ link })).toContain("links: https://example.com opens a new tab without rel=\"noopener\"");
    });
  });

  describe("a page with no visible update date", () => {
    it("asks for a time element", () => {
      expect(buildProblems({ time: "" })).toContain("date: a visible <time datetime=\"YYYY-MM-DD\"> is required");
    });
  });
});

describe("readVisibleText()", () => {
  describe("markup with a script and a line break", () => {
    it("keeps the text only", () => {
      expect(readVisibleText("<p>One<br>two</p><script>var x = 1;</script>")).toBe("One two");
    });
  });
});

describe("readPngSize()", () => {
  describe("a PNG header of 1200 by 630", () => {
    it("reads the size from the IHDR chunk", () => {
      const header = Buffer.alloc(24);
      Buffer.from("89504e470d0a1a0a", "hex").copy(header);
      header.writeUInt32BE(1200, 16);
      header.writeUInt32BE(630, 20);
      expect(readPngSize(header)).toStrictEqual({ width: 1200, height: 630 });
    });
  });

  describe("a file that is not a PNG", () => {
    it("reports no size", () => {
      const notPng = Buffer.from("GIF89a-----------------");
      expect(readPngSize(notPng)).toBeNull();
    });
  });
});

describe("checkRobots()", () => {
  const SITEMAP = `${ORIGIN}/sitemap.xml`;

  describe("a robots file that allows every crawler and names the sitemap", () => {
    it("passes a robots file that allows every crawler", () => {
      expect(checkRobots({ robotsText: `User-agent: *\nAllow: /\n\nSitemap: ${SITEMAP}\n`, sitemapUrl: SITEMAP })).toStrictEqual([]);
    });
  });

  describe("a commented-out Disallow for an AI crawler", () => {
    it("does not count the comment", () => {
      const text = `User-agent: *\nAllow: /\n# User-agent: GPTBot\n# Disallow: /\nSitemap: ${SITEMAP}\n`;
      expect(checkRobots({ robotsText: text, sitemapUrl: SITEMAP })).toStrictEqual([]);
    });
  });

  describe("a Disallow of the root for GPTBot", () => {
    it("names the crawler", () => {
      const text = `User-agent: GPTBot\nDisallow: /\n\nSitemap: ${SITEMAP}\n`;
      expect(checkRobots({ robotsText: text, sitemapUrl: SITEMAP })).toStrictEqual(["robots: gptbot is disallowed from /"]);
    });
  });

  describe("no sitemap line", () => {
    it("names the missing line", () => {
      expect(checkRobots({ robotsText: "User-agent: *\nAllow: /\n", sitemapUrl: SITEMAP })).toStrictEqual([
        `robots: the sitemap line ${SITEMAP} is missing`,
      ]);
    });
  });
});

describe("checkSitemap()", () => {
  describe("a sitemap that lists every route once", () => {
    it("passes the sitemap that lists each route once", () => {
      const xml = `<urlset><url><loc>${ORIGIN}/</loc></url></urlset>`;
      expect(checkSitemap({ sitemapXml: xml, routes: ["/"], origin: ORIGIN })).toStrictEqual([]);
    });
  });

  describe("a sitemap that lists a page of another domain", () => {
    it("names the URL", () => {
      const xml = `<urlset><url><loc>${ORIGIN}/</loc></url><url><loc>https://other.example.com/</loc></url></urlset>`;
      expect(checkSitemap({ sitemapXml: xml, routes: ["/"], origin: ORIGIN })).toStrictEqual([
        "sitemap: https://other.example.com/ is not a page of the site",
      ]);
    });
  });
});

describe("checkLlms()", () => {
  const findFile = (path) => SITE_FILES.has(path);

  describe("an external link and a link to an existing page", () => {
    it("passes an llms.txt with an external and an own link", () => {
      const text = `# Tool\n\n- [Repository](https://github.com/example/tool)\n- [About](${ORIGIN}/about.html)\n- [Home](${ORIGIN}/)\n`;
      expect(checkLlms({ llmsText: text, origin: ORIGIN, findFile })).toStrictEqual([]);
    });
  });

  describe("a link to an own page that is not in the site", () => {
    it("names the link", () => {
      const text = `# Tool\n\n- [Missing](${ORIGIN}/missing.html)\n`;
      expect(checkLlms({ llmsText: text, origin: ORIGIN, findFile })).toStrictEqual([
        `llms.txt: ${ORIGIN}/missing.html has no page in site/`,
      ]);
    });
  });
});

describe("checkSite()", () => {
  describe("the landing page of this repository", () => {
    it("passes every rule", () => {
      const repository = fileURLToPath(new URL("..", import.meta.url));
      expect(checkSite({ root: join(repository, "site") })).toStrictEqual([]);
    });
  });
});
