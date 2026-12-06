// Build time: the "What's new" card's lines, read from CHANGELOG.md (#931).
// next.config.mjs stamps the result into the bundle as an environment
// string, read only by a chunk loaded when the card opens, so the page never
// fetches anything to show it and the copy is never kept by hand.
//
// Other languages (#1047): docs/changelog/<lang>.md holds a translation of
// each version's "### Added" bullets, in CHANGELOG.md's own format and the
// English order. They are stamped as a second string, read by a chunk the
// card loads only in another language; a version not translated shows the
// English lines.

/** Lines on the card: the issue's "trimmed to five per release". */
export const MAX_ITEMS = 5;
/** A line longer than this is cut at a word and ends in an ellipsis. */
export const MAX_LINE = 110;

const VERSION = /^(\d{1,6})\.(\d{1,6})\.(\d{1,6})$/;

/** "1.38.0" as numbers; null for anything else. */
function parse(version) {
  const match = VERSION.exec(version);
  return match ? [Number(match[1]), Number(match[2]), Number(match[3])] : null;
}

function older(a, b) {
  return a[0] - b[0] || a[1] - b[1] || a[2] - b[2];
}

/**
 * One changelog bullet as a short line of plain text: links keep their
 * text; asides in brackets (issue numbers among them) and code and bold
 * marks go. A long line is cut at a word and says so with an ellipsis,
 * never at a clause, which could change what it means.
 */
export function shortLine(bullet) {
  const text = bullet
    .replace(/<!--[\s\S]*?(?:-->|$)/g, '')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\s*\([^()]*\)/g, '')
    .replace(/[`*_]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (text.length <= MAX_LINE) return text;
  const word = text.lastIndexOf(' ', MAX_LINE - 1);
  return `${text.slice(0, word > 0 ? word : MAX_LINE - 1).replace(/[\s,:;.–-]+$/, '')}…`;
}

/** A "Show me" marker: `<!-- show-me: language -->` anywhere in a bullet, unseen on GitHub. */
const SHOW_ME_MARK = /<!--\s*show-me:\s*([a-z][a-z0-9-]*)\s*-->/g;

/**
 * Where a bullet's "Show me" link may point (#931): its markers, then its
 * issue numbers (`#123`), each once and in order. The app maps them to a
 * place (`lib/show-me.ts`); the build knows no places.
 */
export function bulletHints(bullet) {
  const hints = [];
  const add = (hint) => {
    if (!hints.includes(hint)) hints.push(hint);
  };
  for (const match of bullet.matchAll(SHOW_ME_MARK)) add(match[1]);
  for (const match of bullet.replace(SHOW_ME_MARK, '').matchAll(/#(\d{1,6})\b/g)) add(`#${match[1]}`);
  return hints;
}

/** A bullet's bold lead ("**Walkers sit down:** …"), the area it belongs to; null without one. */
function boldLead(bullet) {
  const match = /^\*\*([^*]+)\*\*/.exec(bullet);
  return match ? match[1].replace(/[:.]\s*$/, '').trim() : null;
}

/** Whether a bullet carries a "Show me" marker (`<!-- show-me: … -->`). */
function hasShowMe(bullet) {
  return /<!--\s*show-me:\s*[a-z][a-z0-9-]*\s*-->/.test(bullet);
}

/**
 * `count` of `list`, spread from its first entry to its last, in order.
 * Floored, so ten areas give 0, 2, 4, 6, 9.
 */
function spread(list, count) {
  if (list.length <= count) return [...list];
  if (count <= 1) return list.slice(0, count);
  return Array.from({ length: count }, (_, i) => list[Math.floor((i * (list.length - 1)) / (count - 1))]);
}

/**
 * Up to `MAX_ITEMS` bullets, in file order. Bullets under the same bold
 * lead count as one area, which offers its first bullet. The first area,
 * the release's lead, is always shown. Of the others, areas whose bullet
 * carries a "Show me" marker come next: a release marks the lines it
 * wants to lead people to, its new language among them (#1153). When more
 * are marked than slots are left, the picks spread across them; when
 * fewer, the rest spread across the unmarked areas, as a release that
 * ships two milestones lists one after the other and the first five would
 * all be the first one's. A spread always reaches the last area, where a
 * release's closing line often is. The picks' places in `bullets`, so a
 * translation (#1047) shows the same lines.
 */
export function pickIndices(bullets) {
  const seen = new Set();
  const areas = [];
  bullets.forEach((bullet, index) => {
    const lead = boldLead(bullet);
    if (lead !== null) {
      if (seen.has(lead)) return;
      seen.add(lead);
    }
    areas.push(index);
  });
  if (areas.length <= MAX_ITEMS) return areas;
  const [lead, ...others] = areas;
  const marked = others.filter((index) => hasShowMe(bullets[index]));
  const picked = spread(marked, MAX_ITEMS - 1);
  const rest = others.filter((index) => !marked.includes(index));
  return [lead, ...picked, ...spread(rest, MAX_ITEMS - 1 - picked.length)].sort((a, b) => a - b);
}

/** The bullets `pickIndices` picks. */
export function pickBullets(bullets) {
  return pickIndices(bullets).map((index) => bullets[index]);
}

/**
 * Every released section's Added bullets, newest first in file order:
 * `{ version, bullets }` (under "### Added", whatever follows it on the
 * heading). A translated file (#1047) is read the same way.
 */
function addedSections(changelog) {
  const sections = [];
  let inAdded = false;
  let section = null;
  for (const raw of changelog.split(/\r?\n/)) {
    const line = raw.trimEnd();
    const heading = /^## \[([^\]]+)\]/.exec(line);
    if (heading) {
      section = parse(heading[1]) ? { version: heading[1], bullets: [] } : null;
      if (section) sections.push(section);
      inAdded = false;
      continue;
    }
    if (!section) continue;
    if (/^### /.test(line)) {
      inAdded = /^### Added\b/.test(line);
      continue;
    }
    const bullet = inAdded ? /^- (.+)$/.exec(line) : null;
    if (bullet?.[1]) section.bullets.push(bullet[1]);
  }
  return sections;
}

/** The newest section at or below `version` with Added lines; null for none. */
function newestAdded(changelog, version) {
  const current = parse(version);
  if (!current || typeof changelog !== 'string') return null;
  return addedSections(changelog).find((section) => older(parse(section.version), current) <= 0 && section.bullets.length > 0) ?? null;
}

/**
 * The card's content from a section's bullets at the picked places; null
 * when nothing is left. Each line also gets its own bullet's "Show me"
 * hints (#931), as `hints` beside `items`, when any line has one.
 */
function cardLines(version, bullets, indices) {
  const lines = indices.map((index) => ({ item: shortLine(bullets[index]), hints: bulletHints(bullets[index]) })).filter((line) => line.item !== '');
  if (lines.length === 0) return null;
  const card = { version, items: lines.map((line) => line.item) };
  return lines.some((line) => line.hints.length > 0) ? { ...card, hints: lines.map((line) => line.hints) } : card;
}

/**
 * The newest released section at or below `version` that has Added lines
 * (under "### Added", whatever follows it on the heading): its version and
 * up to five lines picked across it, shortened. A patch release with only
 * fixes keeps the release before it on the card. Null when there is none,
 * as for a missing changelog.
 */
export function whatsNewFor(changelog, version) {
  const found = newestAdded(changelog, version);
  return found ? cardLines(found.version, found.bullets, pickIndices(found.bullets)) : null;
}

/**
 * The card in another language (#1047): the section `whatsNewFor` shows,
 * from a translated changelog holding only `## [version]` headings and
 * their `### Added` bullets, one per English bullet in the same order. The
 * picks are the English ones, so every language shows the same lines. Null
 * when that version isn't translated, or not bullet for bullet: the card
 * then shows English. Each line's "Show me" hints (#931) come from the
 * language's own bullet, so they stay with their line.
 */
export function translatedWhatsNewFor(changelog, translated, version) {
  const found = newestAdded(changelog, version);
  if (!found || typeof translated !== 'string') return null;
  const section = addedSections(translated).find((candidate) => candidate.version === found.version);
  if (!section || section.bullets.length !== found.bullets.length) return null;
  return cardLines(found.version, section.bullets, pickIndices(found.bullets));
}

/** A translated changelog's language, from its file name ("de.md" → "de"); null for any other file. */
export function changelogLanguage(fileName) {
  const match = /^([a-z]{2,3}(?:-[A-Za-z0-9]+)?)\.md$/.exec(fileName);
  return match ? match[1] : null;
}

/**
 * Every translated card (#1047), by language, from the files in
 * `docs/changelog/` (`<lang>.md`): `listFiles` gives their names, `readFile`
 * a file's text. A language without the shown version is left out; a
 * missing folder or file means English only, never a failed build.
 */
export function translatedWhatsNew(readChangelog, listFiles, readFile, version) {
  let changelog;
  let names;
  try {
    changelog = readChangelog();
    names = listFiles();
  } catch {
    return {};
  }
  const cards = {};
  for (const name of [...names].sort()) {
    const lang = changelogLanguage(name);
    if (!lang || lang === 'en') continue;
    let text;
    try {
      text = readFile(name);
    } catch {
      continue;
    }
    const card = translatedWhatsNewFor(changelog, text, version);
    if (card) cards[lang] = card;
  }
  return cards;
}

/** `whatsNewFor` over a file that may be missing: no changelog, no card, never a failed build. */
export function whatsNewFromFile(readText, version) {
  let changelog;
  try {
    changelog = readText();
  } catch {
    return null;
  }
  return whatsNewFor(changelog, version);
}
