import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const SITE_DIR = "site";
const ROOT_PATH = "/";
const HOME_ROUTE = "/";
const HOME_FILE = "index.html";
const NOT_FOUND_FILE = "404.html";
const CNAME_FILE = "CNAME";
const ROBOTS_FILE = "robots.txt";
const SITEMAP_FILE = "sitemap.xml";
const LLMS_FILE = "llms.txt";
const SITEMAP_PATH = "/sitemap.xml";
const TITLE_MIN = 10;
const TITLE_MAX = 65;
const DESCRIPTION_MIN = 70;
const DESCRIPTION_MAX = 175;
const MAIN_WORDS_MIN = 300;
const SHARE_IMAGE_WIDTH = 1200;
const SHARE_IMAGE_HEIGHT = 630;
const PNG_SIGNATURE = "89504e470d0a1a0a";
const PNG_SIGNATURE_BYTES = 8;
const PNG_WIDTH_OFFSET = 16;
const PNG_HEIGHT_OFFSET = 20;
const FIRST = 1;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/u;
const SCHEMA_ORG_TYPES = ["WebSite", "Person", "SoftwareApplication", "WebPage", "FAQPage"];
const OPEN_GRAPH_KEYS = ["og:type", "og:site_name", "og:url", "og:title", "og:description", "og:image", "og:image:width", "og:image:height", "og:image:alt"];
const TWITTER_KEYS = ["twitter:card", "twitter:title", "twitter:description", "twitter:image"];
// Why: search and AI crawlers are allowed on purpose (docs/seo-standards.md, "Crawlers"); a Disallow of "/" for any of them, or for every crawler, fails the check.
export const CRAWLERS = [
  "*",
  "googlebot",
  "bingbot",
  "oai-searchbot",
  "chatgpt-user",
  "gptbot",
  "claude-searchbot",
  "claude-user",
  "claudebot",
  "perplexitybot",
  "perplexity-user",
  "google-extended",
  "applebot",
  "applebot-extended",
  "ccbot",
];

const TITLE_PATTERN = /<title>([^<]*)<\/title>/gu;
const H1_PATTERN = /<h1[\s>]/gu;
const H2_PATTERN = /<h2\b[^>]*>([\s\S]*?)<\/h2>/gu;
const LANG_PATTERN = /<html[^>]*\blang="[^"]+"/u;
const META_PATTERN = /<meta\b([^>]*)>/gu;
const ATTRIBUTE_PATTERN = /\s([\w:-]+)="([^"]*)"/gu;
const CANONICAL_PATTERN = /<link rel="canonical" href="([^"]*)"/gu;
const JSON_LD_PATTERN = /<script type="application\/ld\+json">([\s\S]*?)<\/script>/gu;
const MAIN_PATTERN = /<main\b[\s\S]*?<\/main>/u;
const SCRIPT_OR_STYLE = /<(script|style)\b[\s\S]*?<\/\1>/gu;
const TAG_PATTERN = /<\/?[a-z][^>]*>/giu;
const TIME_PATTERN = /<time datetime="([^"]*)"/gu;
const ANCHOR_PATTERN = /<a\b([^>]*)>/gu;
const HREF_ATTRIBUTE = /\bhref="([^"]*)"/u;
const TARGET_BLANK = /\btarget="_blank"/u;
const REL_ATTRIBUTE = /\brel="([^"]*)"/u;
const LOC_PATTERN = /<loc>([^<]*)<\/loc>/gu;
const LLMS_LINK_PATTERN = /\]\((https?:\/\/[^)\s]+)\)/gu;
const ROBOTS_COMMENT = "#";
const ROBOTS_FIELD_KIND = { "user-agent": "agent", "disallow": "disallow", "sitemap": "sitemap" };

const matchAll = (pattern, text) => [...text.matchAll(pattern)].map((match) => match[FIRST]);

const countWords = (text) => text.split(/\s+/u).filter((word) => word !== "").length;

export const readVisibleText = (html) => html.replaceAll(SCRIPT_OR_STYLE, " ").replaceAll(TAG_PATTERN, " ").replaceAll(/\s+/gu, " ").trim();

const readAttributePairs = (attributes) => [...attributes.matchAll(ATTRIBUTE_PATTERN)].map((match) => [
  match[FIRST],
  match[FIRST + FIRST],
]);

export const readMetaContents = (html) => {
  // Why: meta tags are read one by one, so attribute order does not matter; a repeated key is kept twice and fails the single-value rules.
  return matchAll(META_PATTERN, html).map((attributes) => Object.fromEntries(readAttributePairs(attributes)));
};

const readMetaValues = (metas, key) => metas.filter((meta) => meta.property === key || meta.name === key).map((meta) => meta.content ?? "");

const checkTitle = (html) => {
  const titles = matchAll(TITLE_PATTERN, html);
  if (titles.length !== FIRST) {
    return [`title: ${titles.length} found, expected one`];
  }
  const { length } = titles[0];
  return length < TITLE_MIN || length > TITLE_MAX ? [`title: ${length} characters, expected ${TITLE_MIN}-${TITLE_MAX}`] : [];
};

const checkHeadings = (html) => {
  const problems = [];
  if (!LANG_PATTERN.test(html)) {
    problems.push("html lang: missing");
  }
  if (matchAll(H1_PATTERN, html).length !== FIRST) {
    problems.push("h1: must be exactly one");
  }
  return problems;
};

const checkDescription = (metas) => {
  const values = readMetaValues(metas, "description");
  if (values.length !== FIRST) {
    return [`description: ${values.length} found, expected one`];
  }
  const { length } = values[0];
  return length < DESCRIPTION_MIN || length > DESCRIPTION_MAX ? [`description: ${length} characters, expected ${DESCRIPTION_MIN}-${DESCRIPTION_MAX}`] : [];
};

const checkCanonical = (html, metas, origin, route) => {
  const canonicals = matchAll(CANONICAL_PATTERN, html);
  const expected = `${origin}${route}`;
  if (canonicals.length !== FIRST || canonicals[0] !== expected) {
    return [`canonical: must be one absolute URL, ${expected}`];
  }
  return readMetaValues(metas, "og:url")[0] === expected ? [] : ["og:url: must equal the canonical URL"];
};

const checkSocialTags = (metas, origin) => {
  const problems = [];
  for (const key of [...OPEN_GRAPH_KEYS, ...TWITTER_KEYS]) {
    if (readMetaValues(metas, key).length !== FIRST) {
      problems.push(`${key}: must be present once`);
    }
  }
  if (problems.length > 0) {
    return problems;
  }
  const [ogImage] = readMetaValues(metas, "og:image");
  const [twitterImage] = readMetaValues(metas, "twitter:image");
  if (!ogImage.startsWith(`${origin}/`)) {
    problems.push("og:image: must be an absolute URL on the site");
  }
  if (twitterImage !== ogImage) {
    problems.push("twitter:image: must equal og:image");
  }
  if (readMetaValues(metas, "og:image:width")[0] !== String(SHARE_IMAGE_WIDTH) || readMetaValues(metas, "og:image:height")[0] !== String(SHARE_IMAGE_HEIGHT)) {
    problems.push(`og:image: width and height must be ${SHARE_IMAGE_WIDTH} and ${SHARE_IMAGE_HEIGHT}`);
  }
  return problems;
};

const checkNoindex = (metas) => {
  const robots = metas.filter((meta) => meta.name === "robots").map((meta) => meta.content ?? "");
  return robots.some((content) => content.includes("noindex")) ? ["robots: noindex is not allowed on this page"] : [];
};

const parseJson = (block) => {
  try {
    return JSON.parse(block);
  } catch {
    return undefined;
  }
};

const collectNodes = (value, nodes = []) => {
  if (Array.isArray(value)) {
    value.forEach((item) => collectNodes(item, nodes));
    return nodes;
  }
  if (value === null || typeof value !== "object") {
    return nodes;
  }
  nodes.push(value);
  Object.values(value).forEach((item) => collectNodes(item, nodes));
  return nodes;
};

const checkJsonLd = (html, route) => {
  const blocks = matchAll(JSON_LD_PATTERN, html).map(parseJson);
  if (blocks.some((block) => block === undefined)) {
    return ["json-ld: a script is not valid JSON"];
  }
  const nodes = collectNodes(blocks);
  const isReference = (node) => Object.keys(node).length === FIRST && node["@id"] !== undefined;
  const definitions = nodes.filter((node) => node["@id"] !== undefined && !isReference(node));
  const ids = definitions.map((node) => node["@id"]);
  const problems = [];
  if (new Set(ids).size !== ids.length) {
    problems.push("json-ld: every @id must be unique");
  }
  // Why: a node with only an @id is a reference to another node, and a reference with no node is a link to nothing.
  const references = nodes.filter(isReference).map((node) => node["@id"]);
  for (const reference of references.filter((id) => !ids.includes(id))) {
    problems.push(`json-ld: the reference ${reference} has no node`);
  }
  if (route !== HOME_ROUTE) {
    return problems;
  }
  const types = definitions.map((node) => node["@type"]);
  for (const type of SCHEMA_ORG_TYPES.filter((expected) => !types.includes(expected))) {
    problems.push(`json-ld: the home needs a ${type}`);
  }
  const application = definitions.find((node) => node["@type"] === "SoftwareApplication");
  const person = definitions.find((node) => node["@type"] === "Person");
  if (application !== undefined && person !== undefined && application.author?.["@id"] !== person["@id"]) {
    problems.push("json-ld: the SoftwareApplication author must link to the Person");
  }
  const faq = definitions.find((node) => node["@type"] === "FAQPage");
  const visible = readVisibleText(html);
  for (const question of faq?.mainEntity ?? []) {
    if (!visible.includes(question.name)) {
      problems.push(`json-ld: the FAQ question "${question.name}" is not visible on the page`);
    }
  }
  return problems;
};

const checkStaticContent = (html) => {
  // Why: the text is read from the HTML the server sends, so a crawler and an AI reader without JavaScript get the same content.
  const main = MAIN_PATTERN.exec(html)?.[0] ?? "";
  const problems = [];
  if (countWords(readVisibleText(main)) < MAIN_WORDS_MIN) {
    problems.push(`main: fewer than ${MAIN_WORDS_MIN} words in the static HTML`);
  }
  const mainText = readVisibleText(main);
  for (const heading of matchAll(H2_PATTERN, main).map((text) => readVisibleText(text))) {
    if (!mainText.includes(heading)) {
      problems.push(`h2: "${heading}" is not in the static HTML`);
    }
  }
  return problems;
};

const checkUpdatedDate = (html) => {
  // Why: a visitor and an AI reader see when the page was last changed, in the HTML and not only in the JSON-LD.
  const dates = matchAll(TIME_PATTERN, html);
  return dates.some((date) => ISO_DATE.test(date)) ? [] : ["date: a visible <time datetime=\"YYYY-MM-DD\"> is required"];
};

const checkExternalLinks = (html) => {
  return matchAll(ANCHOR_PATTERN, html)
    .filter((attributes) => TARGET_BLANK.test(attributes) && /\bhref="https?:/u.test(attributes))
    .filter((attributes) => !(REL_ATTRIBUTE.exec(attributes)?.[FIRST] ?? "").split(" ").includes("noopener"))
    .map((attributes) => `links: ${HREF_ATTRIBUTE.exec(attributes)?.[FIRST]} opens a new tab without rel="noopener"`);
};

export const checkPage = ({ html, route, origin }) => {
  const metas = readMetaContents(html);
  return [
    ...checkTitle(html),
    ...checkHeadings(html),
    ...checkDescription(metas),
    ...checkCanonical(html, metas, origin, route),
    ...checkSocialTags(metas, origin),
    ...checkNoindex(metas),
    ...checkJsonLd(html, route),
    ...checkStaticContent(html),
    ...checkUpdatedDate(html),
    ...checkExternalLinks(html),
  ];
};

export const readPngSize = (buffer) => {
  // Why: a share image is a PNG; its size is read from the IHDR chunk so a file of another size or format fails the check, not a social card.
  if (buffer.subarray(0, PNG_SIGNATURE_BYTES).toString("hex") !== PNG_SIGNATURE) {
    return null;
  }
  return { width: buffer.readUInt32BE(PNG_WIDTH_OFFSET), height: buffer.readUInt32BE(PNG_HEIGHT_OFFSET) };
};

export const checkShareImageFile = ({ html, origin, readFile, findFile }) => {
  const [ogImage] = readMetaValues(readMetaContents(html), "og:image");
  if (ogImage === undefined || !ogImage.startsWith(origin)) {
    return [];
  }
  const path = ogImage.slice(origin.length).replace(/^\//u, "");
  if (!findFile(path)) {
    return [`og:image: ${ogImage} has no file in ${SITE_DIR}/`];
  }
  const size = readPngSize(readFile(path));
  return size === null || size.width !== SHARE_IMAGE_WIDTH || size.height !== SHARE_IMAGE_HEIGHT
    ? [`og:image: ${ogImage} is not a ${SHARE_IMAGE_WIDTH}x${SHARE_IMAGE_HEIGHT} PNG`]
    : [];
};

const parseRobotsLines = (robotsText) =>
  robotsText.split("\n").flatMap((rawLine) => {
    const line = rawLine.split(ROBOTS_COMMENT)[0].trim();
    const separator = line.indexOf(":");
    if (separator === -1) {
      return [];
    }
    const field = line.slice(0, separator).trim().toLowerCase();
    return [{ kind: ROBOTS_FIELD_KIND[field] ?? "other", value: line.slice(separator + FIRST).trim() }];
  });

const findDisallowProblems = (agents, path) => {
  if (path !== ROOT_PATH) {
    return [];
  }
  return agents.filter((agent) => CRAWLERS.includes(agent)).map((agent) => `robots: ${agent} is disallowed from /`);
};

// Why: a group is its User-agent lines and the rules after them; a User-agent line after a rule starts the next group.
const ROBOTS_STEPS = {
  agent: (state, value) => ({
    ...state,
    agents: state.readingRules ? [value.toLowerCase()] : [...state.agents, value.toLowerCase()],
    readingRules: false,
  }),
  disallow: (state, value) => ({
    ...state,
    readingRules: true,
    problems: [...state.problems, ...findDisallowProblems(state.agents, value)],
  }),
  sitemap: (state, value) => ({
    ...state,
    readingRules: true,
    hasSitemap: state.hasSitemap || value === state.sitemapUrl,
  }),
  other: (state) => ({ ...state, readingRules: true }),
};

export const checkRobots = ({ robotsText, sitemapUrl }) => {
  const start = { agents: [], readingRules: false, hasSitemap: false, problems: [], sitemapUrl };
  const steps = parseRobotsLines(robotsText);
  const state = steps.reduce((current, { kind, value }) => ROBOTS_STEPS[kind](current, value), start);
  const missing = `robots: the sitemap line ${sitemapUrl} is missing`;
  return state.hasSitemap ? state.problems : [...state.problems, missing];
};

export const checkSitemap = ({ sitemapXml, routes, origin }) => {
  // Why: the sitemap lists every page once, so a crawler finds each page without following links.
  const locations = matchAll(LOC_PATTERN, sitemapXml);
  const expected = routes.map((route) => `${origin}${route}`);
  const problems = [];
  if (new Set(locations).size !== locations.length) {
    problems.push("sitemap: a page is listed more than once");
  }
  for (const url of expected.filter((item) => !locations.includes(item))) {
    problems.push(`sitemap: ${url} is missing`);
  }
  for (const url of locations.filter((item) => !expected.includes(item))) {
    problems.push(`sitemap: ${url} is not a page of the site`);
  }
  return problems;
};

export const checkLlms = ({ llmsText, origin, findFile }) => {
  // Why: a link to the own site must reach a file of the site; an external link is the author's choice and is not resolved here.
  const problems = llmsText.startsWith("# ") ? [] : ["llms.txt: must start with a title line (# name)"];
  for (const url of matchAll(LLMS_LINK_PATTERN, llmsText)) {
    if (url.startsWith(origin)) {
      const path = url.slice(origin.length).split(/[?#]/u)[0].replace(/^\//u, "");
      const file = path === "" ? HOME_FILE : path;
      if (!findFile(file) && !findFile(join(file, HOME_FILE))) {
        problems.push(`llms.txt: ${url} has no page in ${SITE_DIR}/`);
      }
    }
  }
  return problems;
};

const listHtmlFiles = (directory) => readdirSync(directory).filter((name) => name.endsWith(".html"));

export const checkSite = ({ root = join(process.cwd(), SITE_DIR) } = {}) => {
  const read = (name) => readFileSync(join(root, name), "utf8");
  const findFile = (name) => existsSync(join(root, name));
  const origin = `https://${read(CNAME_FILE).trim()}`;
  const pageFiles = listHtmlFiles(root).filter((name) => name !== NOT_FOUND_FILE);
  const routes = pageFiles.map((name) => (name === HOME_FILE ? HOME_ROUTE : `/${name}`));
  const pageProblems = pageFiles.flatMap((name, index) => {
    const html = read(name);
    const problems = [
      ...checkPage({ html, origin, route: routes[index] }),
      ...checkShareImageFile({ findFile, html, origin, readFile: (path) => readFileSync(join(root, path)) }),
    ];
    return problems.map((problem) => `${routes[index]}: ${problem}`);
  });
  const notFoundProblems = findFile(NOT_FOUND_FILE) && !read(NOT_FOUND_FILE).includes("noindex") ? [`${NOT_FOUND_FILE}: must be noindex`] : [];
  return [
    ...pageProblems,
    ...notFoundProblems,
    ...checkRobots({ robotsText: read(ROBOTS_FILE), sitemapUrl: `${origin}${SITEMAP_PATH}` }),
    ...checkSitemap({ sitemapXml: read(SITEMAP_FILE), routes, origin }),
    ...checkLlms({ llmsText: read(LLMS_FILE), origin, findFile }),
  ];
};

const isMain = () => process.argv[FIRST] !== undefined && import.meta.url === pathToFileURL(process.argv[FIRST]).href;

if (isMain()) {
  const problems = checkSite();
  if (problems.length > 0) {
    process.stdout.write(`${problems.join("\n")}\n`);
    process.exitCode = FIRST;
  } else {
    process.stdout.write("check-seo: every page passes docs/seo-standards.md.\n");
  }
}
