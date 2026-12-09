// GENERATED from shared/pr-list.js in the repository this mod is developed in. Edit that file, not this copy.
// @ts-check
// The pull requests each space tracks, as the Spaces list stores them: what a
// link to one is, and how the lists change. Pure: no herdr or gpui imports
// (test/space-prs.test.js). The Spaces list draws them (prs.js) and the space
// menu untracks them, so both read and write through this file.

/**
 * Shared state: { [spaceId]: ref[] } in the order added, a ref being the PR's URL
 * (https://github.com/o/r/pull/1, https://bitbucket.org/w/r/pull-requests/1).
 * Earlier lists held "owner/repo#1" for GitHub: still read.
 */
export const PRS_KEY = "space.prs";
/** @typedef {Record<string, string[]>} StoredPrs */

/** @param {unknown} v @returns {v is Record<string, unknown>} */
const isRecord = (v) => typeof v === "object" && v !== null && !Array.isArray(v);

// The hosts' limits on owner and repository names, checked strictly: refs are
// passed to a script and opened as URLs.
const NAME = "[A-Za-z0-9](?:[A-Za-z0-9._-]{0,99})";
const GITHUB = new RegExp(`^https?://(?:www\\.)?github\\.com/(${NAME})/(${NAME})/pull/(\\d{1,9})(?:[/?#].*)?$`);
const BITBUCKET = new RegExp(`^https?://(?:www\\.)?bitbucket\\.org/(${NAME})/(${NAME})/pull-requests/(\\d{1,9})(?:[/?#].*)?$`);
const SHORT = new RegExp(`^(${NAME})/(${NAME})#(\\d{1,9})$`);

/**
 * A PR's URL in the one form stored, from a GitHub or Bitbucket PR URL or
 * "owner/repo#123" (GitHub), else null.
 * @param {unknown} text
 */
export function parseRef(text) {
  if (typeof text !== "string") return null;
  const t = text.trim();
  const bb = BITBUCKET.exec(t);
  const m = bb ?? GITHUB.exec(t) ?? SHORT.exec(t);
  if (!m || m[2].endsWith(".git") || Number(m[3]) <= 0) return null;
  return bb
    ? `https://bitbucket.org/${m[1]}/${m[2]}/pull-requests/${Number(m[3])}`
    : `https://github.com/${m[1]}/${m[2]}/pull/${Number(m[3])}`;
}

/**
 * Every ref in a label's text, once each, in order. Anything else is skipped.
 * @param {unknown} text
 */
export function parseRefs(text) {
  if (typeof text !== "string") return [];
  return [...new Set(text.split(/[\s,]+/).map(parseRef).filter((r) => r !== null))];
}

/**
 * The stored PRs, from whatever is in shared state. Malformed entries go.
 * @param {unknown} raw
 * @returns {StoredPrs}
 */
export function parseStored(raw) {
  /** @type {StoredPrs} */
  const out = {};
  if (!isRecord(raw)) return out;
  for (const [space, refs] of Object.entries(raw)) {
    if (!space || !Array.isArray(refs)) continue;
    const good = [...new Set(refs.map(parseRef).filter((r) => r !== null))];
    if (good.length) out[space] = good;
  }
  return out;
}

/**
 * `stored` with `add` appended to the space's list and `remove` taken out.
 * A space left with none is dropped.
 * @param {StoredPrs} stored @param {string} space @param {string[]} add @param {string[]} [remove]
 * @returns {StoredPrs}
 */
export function changeSpace(stored, space, add, remove = []) {
  const gone = new Set(remove);
  const list = [...new Set([...(stored[space] ?? []), ...add])].filter((r) => !gone.has(r));
  const out = { ...stored };
  if (list.length) out[space] = list;
  else delete out[space];
  return out;
}

/**
 * `stored` without the spaces on this computer that are gone. Spaces on other
 * machines ("machine/sp…") are kept: they may only be out of reach.
 * @param {StoredPrs} stored @param {Iterable<string>} live
 * @returns {StoredPrs}
 */
export function withoutClosed(stored, live) {
  const ids = new Set(live);
  return Object.fromEntries(Object.entries(stored).filter(([space]) => space.includes("/") || ids.has(space)));
}

/**
 * Shared state, the shape of PRS_KEY: the PRs the person or an agent stopped
 * tracking on each space. A space's branch's own PR is found without being
 * asked for (prs.js), so one taken off has to be remembered or it would come
 * straight back. Adding it by hand forgets it again.
 */
export const DISMISSED_KEY = "space.prs.dismissed";

/**
 * The lists after `refs` stop being tracked on a space.
 * @param {StoredPrs} prs @param {StoredPrs} dismissed @param {string} space @param {string[]} refs
 * @returns {{ prs: StoredPrs, dismissed: StoredPrs }}
 */
export function untrack(prs, dismissed, space, refs) {
  return { prs: changeSpace(prs, space, [], refs), dismissed: changeSpace(dismissed, space, refs) };
}

/**
 * The lists after `refs` are added to a space by hand or by an agent: asked
 * for, so no longer dismissed.
 * @param {StoredPrs} prs @param {StoredPrs} dismissed @param {string} space @param {string[]} refs
 * @returns {{ prs: StoredPrs, dismissed: StoredPrs }}
 */
export function track(prs, dismissed, space, refs) {
  return { prs: changeSpace(prs, space, refs), dismissed: changeSpace(dismissed, space, [], refs) };
}

/**
 * `prs` with the PR found for a space's branch, unless it was taken off that
 * space before.
 * @param {StoredPrs} prs @param {StoredPrs} dismissed @param {string} space @param {string} ref
 * @returns {StoredPrs}
 */
export function withFound(prs, dismissed, space, ref) {
  return (dismissed[space] ?? []).includes(ref) ? prs : changeSpace(prs, space, [ref]);
}
