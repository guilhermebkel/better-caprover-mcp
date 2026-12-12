import { gzipSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { collectImageSources, collectScriptSources, findFontFaceProblems, findOverBudget, measureSite } from "./check-budgets.mjs";

describe("collectScriptSources()", () => {
  describe("a page with a module script, a no-module fallback and the owner's tag loader", () => {
    it("keeps only the local scripts that modern browsers load", () => {
      const html = [
        "<script src=\"/app.js\" defer></script>",
        "<script src=\"/legacy.js\" noModule></script>",
        "<script async src=\"https://static.guilherr.me/js/gbkel.js\"></script>",
        "<script src=\"fan-tilt.js\"></script>",
      ].join("");
      expect(collectScriptSources(html)).toStrictEqual(["/app.js", "fan-tilt.js"]);
    });
  });
});

describe("collectImageSources()", () => {
  describe("icons and images, some of them data URIs", () => {
    it("keeps the local files only", () => {
      const html = "<link rel=\"icon\" href=\"data:image/svg+xml,x\"><link rel=\"apple-touch-icon\" href=\"apple.png\"><img src=\"/a.png\" alt=\"\">";
      expect(collectImageSources(html)).toStrictEqual(["apple.png", "/a.png"]);
    });
  });
});

describe("measureSite()", () => {
  describe("a page whose inline style and script are counted", () => {
    it("leaves the style and script text out of the html weight", () => {
      const html = "<style>body{color:red}</style><p>hi</p><script>var a = 1;</script>";
      const sizes = measureSite({ html, readFile: () => "" });
      expect(sizes.html).toBe(gzipSync("<p>hi</p>").length);
      expect(sizes.css).toBe(gzipSync("body{color:red}").length);
      expect(sizes.js).toBe(gzipSync("var a = 1;").length);
    });
  });
});

describe("findOverBudget()", () => {
  describe("a weight of exactly the budget", () => {
    it("is within budget", () => {
      expect(findOverBudget({ label: "js", bytes: 2048, budgetKib: 2 })).toBeUndefined();
    });
  });

  describe("a weight of one byte over the budget", () => {
    it("names the label, the weight and the budget", () => {
      expect(findOverBudget({ label: "js", bytes: 2049, budgetKib: 2 })).toBe("js: 2049 bytes gzip > 2048 (budget 2 KiB)");
    });
  });
});

describe("findFontFaceProblems()", () => {
  describe("a font face that loads woff2 first, shows text while loading and names a unicode-range", () => {
    it("reports nothing", () => {
      const css = "@font-face{font-family:'Geist';src:url(/fonts/geist.woff2) format('woff2');font-display:swap;unicode-range:U+0000-00FF}";
      expect(findFontFaceProblems(css)).toStrictEqual([]);
    });
  });

  describe("a font face whose first format is woff", () => {
    it("names the file", () => {
      const css = "@font-face{font-family:'Geist';src:url(/fonts/geist.woff) format('woff');font-display:swap;unicode-range:U+0000-00FF}";
      expect(findFontFaceProblems(css)).toStrictEqual(["first format is not woff2: /fonts/geist.woff"]);
    });
  });

  describe("a font face with no font-display", () => {
    it("names the file", () => {
      const css = "@font-face{font-family:'Geist';src:url(/fonts/geist.woff2) format('woff2');unicode-range:U+0000-00FF}";
      expect(findFontFaceProblems(css)).toStrictEqual(["no font-display swap or optional: /fonts/geist.woff2"]);
    });
  });

  describe("a font face with no unicode-range", () => {
    it("reports that it is not a subset", () => {
      const css = "@font-face{font-family:'Geist';src:url(/fonts/geist.woff2) format('woff2');font-display:swap}";
      expect(findFontFaceProblems(css)).toStrictEqual(["no unicode-range (not a subset): /fonts/geist.woff2"]);
    });
  });
});
