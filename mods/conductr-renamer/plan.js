// @ts-check
// Which Spaces to rename, and to what. Pure: main.js gathers the facts and
// carries out the plan.
//
// A Space's name comes from, best first:
//   1. its only tab, when you named that tab;
//   2. its first Claude session's name, when you set one (/rename);
//   3. that session's terminal title (Claude's summary of the work).
// Only a Space Herdr named itself, or one this mod named last, is touched: a
// name you give a Space stands. Renaming a Space to "" hands it back.

/** Longest name written, in characters. */
export const MAX = 32;

/**
 * @typedef {object} Space what the plan reads of a Herdr space
 * @property {string} id
 * @property {string} name
 * @property {boolean} named someone named it (Herdr's own names don't count)
 * @property {{ name: string, named: boolean }[]} tabs
 */
/** @typedef {{ session: string | null, title: string | null }} Found a Space's primary agent */
/** @typedef {Record<string, string>} Owned space id -> the name this mod last wrote */
/** @typedef {{ id: string, name: string }} Rename `name` "": back to Herdr's own name */

/**
 * Control characters become spaces, runs of whitespace one space, ends trimmed.
 * @param {unknown} text
 */
export const scrub = (text) => String(text ?? "").replace(/[\x00-\x1F\x7F]/g, " ").replace(/\s+/g, " ").trim();

/** @param {string} text */
const cap = (text) => Array.from(text).slice(0, MAX).join("").trim();

/**
 * Claude's terminal title as a name: without its leading spinner, null while
 * it is still the product-name placeholder, long ones cut at a word with "…".
 * @param {unknown} raw
 * @returns {string | null}
 */
export function liveTitle(raw) {
  const title = scrub(raw).replace(/^[^\p{L}\p{N}]+/u, "").trim();
  const low = title.toLowerCase();
  if (!title || low === "claude" || low === "claude code" || low.startsWith("claude: ")) return null;
  const chars = Array.from(title);
  if (chars.length <= MAX) return title;
  const head = chars.slice(0, MAX - 1).join("");
  const cut = head.lastIndexOf(" ");
  return `${(cut > 0 ? head.slice(0, cut) : head).trimEnd()}…`;
}

/**
 * The name a Space should carry, or null when there is nothing to go by.
 * @param {Space} space
 * @param {Found | undefined} found
 * @returns {string | null}
 */
export function pick(space, found) {
  const only = space.tabs.length === 1 ? space.tabs[0] : null;
  if (only?.named && scrub(only.name)) return cap(scrub(only.name));
  if (scrub(found?.session)) return cap(scrub(found.session));
  return found?.title ? liveTitle(found.title) : null;
}

/**
 * The renames to make and the ownership record afterwards.
 * @param {Space[]} spaces
 * @param {Record<string, Found>} found by space id
 * @param {Owned} owned
 * @returns {{ owned: Owned, renames: Rename[] }}
 */
export function plan(spaces, found, owned) {
  const next = { ...owned };
  /** @type {Rename[]} */
  const renames = [];
  // No spaces at all is the app starting up, not every Space closing: keep the record.
  if (spaces.length > 0) {
    const live = new Set(spaces.map((s) => s.id));
    for (const id of Object.keys(next)) if (!live.has(id)) delete next[id];
  }
  for (const s of spaces) {
    const mine = next[s.id];
    if (s.named && s.name !== mine) {
      delete next[s.id]; // you named it: it stands
      continue;
    }
    const want = pick(s, found[s.id]);
    if (want) {
      next[s.id] = want;
      if (s.name !== want) renames.push({ id: s.id, name: want });
    } else if (mine !== undefined) {
      delete next[s.id]; // nothing to go by: Herdr's name again
      if (s.named) renames.push({ id: s.id, name: "" });
    }
  }
  return { owned: next, renames };
}

/**
 * The ownership record from whatever is stored.
 * @param {string | null} text
 * @returns {Owned}
 */
export function parseOwned(text) {
  try {
    const v = JSON.parse(text ?? "{}");
    if (typeof v !== "object" || v === null || Array.isArray(v)) return {};
    return Object.fromEntries(Object.entries(v).filter(([, name]) => typeof name === "string"));
  } catch {
    return {};
  }
}

/**
 * The session name you set with /rename, from Claude Code's session file
 * (~/.claude/sessions/<pid>.json); null when Claude made the name up.
 * @param {string | null} text
 * @returns {string | null}
 */
export function userSessionName(text) {
  try {
    const s = text ? JSON.parse(text) : null;
    return s && s.nameSource !== "derived" && typeof s.name === "string" ? s.name : null;
  } catch {
    return null;
  }
}
