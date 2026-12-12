import { readFileSync } from "node:fs";
import { join } from "node:path";
import { gzipSync } from "node:zlib";
import { pathToFileURL } from "node:url";

const BYTES_PER_KIB = 1024;
const SITE_DIR = "site";
const PAGE_FILE = "index.html";
// Why: each budget is the size the landing page has today plus a short margin; a raise needs a line in docs/adr/0018-landing-page-checks-budgets-and-self-hosted-fonts.md.
export const BUDGETS_KIB = { html: 19, css: 7, js: 2.5, images: 7.5 };
const STYLE_BLOCK = /<style\b[^>]*>([\s\S]*?)<\/style>/gu;
const SCRIPT_BLOCK = /<script\b([^>]*)>([\s\S]*?)<\/script>/gu;
const SCRIPT_SOURCE = /\ssrc="([^"]+)"/u;
const NO_MODULE_ATTRIBUTE = /\snoModule\b/u;
const JSON_LD_TYPE = /type="application\/ld\+json"/u;
const ICON_LINK = /<link\b[^>]*\brel="(?:icon|apple-touch-icon)"[^>]*>/gu;
const STYLESHEET_LINK = /<link\b[^>]*\brel="stylesheet"[^>]*>/gu;
const IMAGE_TAG = /<img\b[^>]*>/gu;
const HREF_ATTRIBUTE = /\shref="([^"]+)"/u;
const IMG_SOURCE = /\ssrc="([^"]+)"/u;
const FONT_FACE = /@font-face\s*\{([^}]*)\}/gu;
const FONT_SOURCE = /url\(["']?([^"')]+)["']?\)/u;
const WOFF2_SUFFIX = ".woff2";
const UNICODE_RANGE = /unicode-range:/u;
const FONT_DISPLAY = /font-display:\s*(?:swap|optional)/u;
// Why: a relative path or a path from the root is a file of this site; an address with a scheme (https:, data:) is the owner's tag loader or another site, which this budget does not count.
const REMOTE_SOURCE = /^(?:[a-z][a-z0-9+.-]*:|\/\/)/iu;

const isLocal = (source) => !REMOTE_SOURCE.test(source);

const readAttribute = (pattern, tag) => pattern.exec(tag)?.[1];

export const stripBlocks = (html) => html.replaceAll(STYLE_BLOCK, "").replaceAll(SCRIPT_BLOCK, "");

export const collectInlineStyles = (html) => [...html.matchAll(STYLE_BLOCK)].map((match) => match[1]);

export const collectStylesheetSources = (html) =>
  [...html.matchAll(STYLESHEET_LINK)]
    .map((match) => readAttribute(HREF_ATTRIBUTE, match[0]))
    .filter((source) => source !== undefined && isLocal(source));

export const collectScriptSources = (html) => {
  // Why: a script with noModule is only run by browsers without ES modules, so this budget does not count it.
  return [...html.matchAll(SCRIPT_BLOCK)]
    .filter((match) => !NO_MODULE_ATTRIBUTE.test(match[1]))
    .map((match) => readAttribute(SCRIPT_SOURCE, match[1]))
    .filter((source) => source !== undefined && isLocal(source));
};

export const collectInlineScripts = (html) => {
  // Why: JSON-LD is data read by crawlers, not code the visitor runs, so it is left out of the JavaScript budget.
  return [...html.matchAll(SCRIPT_BLOCK)]
    .filter((match) => !SCRIPT_SOURCE.test(match[1]) && !NO_MODULE_ATTRIBUTE.test(match[1]))
    .filter((match) => !JSON_LD_TYPE.test(match[1]))
    .map((match) => match[2]);
};

export const collectImageSources = (html) => {
  const icons = [...html.matchAll(ICON_LINK)].map((match) => readAttribute(HREF_ATTRIBUTE, match[0]));
  const images = [...html.matchAll(IMAGE_TAG)].map((match) => readAttribute(IMG_SOURCE, match[0]));
  return [...icons, ...images].filter((source) => source !== undefined && isLocal(source));
};

export const findFontFaceProblems = (css) => {
  // Why: each @font-face loads woff2 first (the smallest format a browser reads), shows text while it loads, and names a unicode-range, so each file is a subset of one script.
  return [...css.matchAll(FONT_FACE)].flatMap((match) => {
    const block = match[1];
    const firstSource = readAttribute(FONT_SOURCE, block) ?? "";
    const problems = [];
    if (!firstSource.endsWith(WOFF2_SUFFIX)) {
      problems.push(`first format is not woff2: ${firstSource || "(no url)"}`);
    }
    if (!FONT_DISPLAY.test(block)) {
      problems.push(`no font-display swap or optional: ${firstSource || "(no url)"}`);
    }
    if (!UNICODE_RANGE.test(block)) {
      problems.push(`no unicode-range (not a subset): ${firstSource || "(no url)"}`);
    }
    return problems;
  });
};

export const getGzipSize = (content) => gzipSync(content).length;

export const findOverBudget = ({ label, bytes, budgetKib }) => {
  // Why: the budget is compared in gzip bytes, the size a visitor downloads, so a change that only adds whitespace does not look like a regression.
  const budgetBytes = budgetKib * BYTES_PER_KIB;
  return bytes > budgetBytes ? `${label}: ${bytes} bytes gzip > ${budgetBytes} (budget ${budgetKib} KiB)` : undefined;
};

export const measureSite = ({ html, readFile }) => {
  const css = [...collectInlineStyles(html), ...collectStylesheetSources(html).map(readFile)].join("\n");
  const js = [...collectInlineScripts(html), ...collectScriptSources(html).map(readFile)].join("\n");
  const images = collectImageSources(html).map(readFile);
  return {
    html: getGzipSize(stripBlocks(html)),
    css: getGzipSize(css),
    js: getGzipSize(js),
    images: images.reduce((sum, content) => sum + getGzipSize(content), 0),
  };
};

const readSiteFile = (source) => {
  const path = join(process.cwd(), SITE_DIR, source.replace(/^\//u, ""));
  return readFileSync(path);
};

const isMain = () => process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isMain()) {
  const pagePath = join(process.cwd(), SITE_DIR, PAGE_FILE);
  const html = readFileSync(pagePath, "utf8");
  const sizes = measureSite({ html, readFile: readSiteFile });
  const stylesheets = collectStylesheetSources(html).map((source) => readSiteFile(source).toString("utf8"));
  const css = [...collectInlineStyles(html), ...stylesheets];
  const overBudget = Object.entries(BUDGETS_KIB).map(([kind, budgetKib]) =>
    findOverBudget({ label: kind, bytes: sizes[kind], budgetKib }),
  );
  const fontProblems = css.flatMap(findFontFaceProblems).map((problem) => `font: ${problem}`);
  const problems = [...overBudget, ...fontProblems].filter((problem) => problem !== undefined);
  const formatKib = (bytes) => (bytes / BYTES_PER_KIB).toFixed(1);
  process.stdout.write(
    `check-budgets: html ${formatKib(sizes.html)} KiB, css ${formatKib(sizes.css)} KiB, js ${formatKib(sizes.js)} KiB, images ${formatKib(sizes.images)} KiB (gzip).\n`,
  );
  if (problems.length > 0) {
    process.stderr.write(`${problems.join("\n")}\n`);
    process.exit(1);
  }
}
