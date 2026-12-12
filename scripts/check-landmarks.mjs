import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const SITE_DIR = "site";
const FIRST = 1;
const BODY_PATTERN = /<body\b[^>]*>([\s\S]*)<\/body>/u;
const FOCUSABLE_PATTERN = /<(a|button|input|select|textarea)\b[^>]*>/iu;
const SNIPPET_LENGTH = 80;
const SKIP_LINK_PATTERN = /<a\b[^>]*\bclass="skip-link"[^>]*\bhref="#([^"]+)"[^>]*>/u;
const ID_ATTRIBUTE = /\bid="([^"]+)"/gu;
const SECTION_PATTERN = /<section\b([^>]*)>/gu;
const LABELLED_BY = /\baria-labelledby="([^"]+)"/u;
const IMG_PATTERN = /<img\b[^>]*>/gu;
const ALT_ATTRIBUTE = /\salt="/u;
const MAIN_PATTERN = /<main\b/gu;
const HEADER_PATTERN = /<header\b/u;
const FOOTER_PATTERN = /<footer\b/u;

const matchAll = (pattern, text) => [...text.matchAll(pattern)];

const readIds = (html) => new Set(matchAll(ID_ATTRIBUTE, html).map((match) => match[FIRST]));

export const checkSkipLink = (html) => {
  // Why: the skip link is the first thing a keyboard user reaches, so it must be the first focusable element of the body and jump to an element that exists.
  const body = BODY_PATTERN.exec(html)?.[FIRST] ?? "";
  const first = FOCUSABLE_PATTERN.exec(body)?.[0] ?? "";
  if (!SKIP_LINK_PATTERN.test(first)) {
    return ["skip link: the first focusable element must be a.skip-link to an element of the page"];
  }
  const target = SKIP_LINK_PATTERN.exec(first)[FIRST];
  return readIds(html).has(target) ? [] : [`skip link: #${target} is not an element of the page`];
};

export const checkRegions = (html) => {
  const problems = [];
  if (matchAll(MAIN_PATTERN, html).length !== FIRST) {
    problems.push("main: exactly one main element");
  }
  if (!HEADER_PATTERN.test(html)) {
    problems.push("header: missing");
  }
  if (!FOOTER_PATTERN.test(html)) {
    problems.push("footer: missing");
  }
  return problems;
};

export const checkSections = (html) => {
  // Why: a section is a named region for a screen reader, so its name is the heading it holds, and that id must exist.
  const ids = readIds(html);
  return matchAll(SECTION_PATTERN, html).flatMap((match) => {
    const labelledBy = LABELLED_BY.exec(match[FIRST])?.[FIRST];
    if (labelledBy === undefined) {
      return ["section: every section needs aria-labelledby"];
    }
    return ids.has(labelledBy) ? [] : [`section: aria-labelledby="${labelledBy}" is not an id of the page`];
  });
};

export const checkImages = (html) => {
  return matchAll(IMG_PATTERN, html)
    .filter((match) => !ALT_ATTRIBUTE.test(match[0]))
    .map((match) => `img: an image has no alt attribute: ${match[0].slice(0, SNIPPET_LENGTH)}`);
};

export const checkLandmarks = (html) => [
  ...checkSkipLink(html),
  ...checkRegions(html),
  ...checkSections(html),
  ...checkImages(html),
];

const isMain = () => process.argv[FIRST] !== undefined && import.meta.url === pathToFileURL(process.argv[FIRST]).href;

if (isMain()) {
  const root = join(process.cwd(), SITE_DIR);
  const pages = readdirSync(root).filter((name) => name.endsWith(".html") && name !== "404.html");
  const problems = pages.flatMap((name) => {
    const html = readFileSync(join(root, name), "utf8");
    return checkLandmarks(html).map((problem) => `${name}: ${problem}`);
  });
  if (problems.length > 0) {
    process.stdout.write(`${problems.join("\n")}\n`);
    process.exitCode = FIRST;
  } else {
    process.stdout.write("check-landmarks: every page has the skip link, the regions and labelled sections.\n");
  }
}
