// GENERATED from shared/pr-search.js in the repository this mod is developed in. Edit that file, not this copy.
// @ts-check
// What the pull request lines know about each pull request, for the picker to
// search: the spaces list (conductr-side) is the one asking GitHub, and puts
// its answers here.

/**
 * Shared-state key. Stored as [{ ref, number, title, state: "draft" | "open" |
 * "merged" | "closed", author, mine: true | false | null }], one for each
 * tracked pull request that was found.
 */
export const PR_FOUND_KEY = "space.prs.found";

const STATES = /** @type {const} */ (["draft", "open", "merged", "closed"]);

/**
 * @typedef {object} Found
 * @property {string} ref     its URL, as the space's list stores it
 * @property {number} number
 * @property {string} title
 * @property {"draft" | "open" | "merged" | "closed"} state
 * @property {string} author  "" when not known
 * @property {boolean | null} mine  whoever is looking wrote it; null: not known
 */

/** @param {unknown} v @returns {v is Record<string, unknown>} */
const isRecord = (v) => typeof v === "object" && v !== null && !Array.isArray(v);

/**
 * What is worth searching of each status: the ones that were found.
 * @param {Iterable<Found & { missing?: boolean }>} statuses
 * @returns {Found[]}
 */
export function findable(statuses) {
  /** @type {Found[]} */
  const out = [];
  for (const s of statuses) {
    if (!s.missing) out.push({ ref: s.ref, number: s.number, title: s.title, state: s.state, author: s.author, mine: s.mine });
  }
  return out;
}

/**
 * The pull requests in whatever is stored: anything that isn't one is left out.
 * @param {unknown} stored
 * @returns {Found[]}
 */
export function parseFound(stored) {
  /** @type {Found[]} */
  const out = [];
  for (const one of Array.isArray(stored) ? stored : []) {
    if (!isRecord(one) || typeof one.ref !== "string" || !one.ref) continue;
    if (typeof one.number !== "number" || !Number.isSafeInteger(one.number) || one.number <= 0) continue;
    const state = STATES.find((s) => s === one.state);
    if (!state) continue;
    out.push({
      ref: one.ref, number: one.number, title: typeof one.title === "string" ? one.title : "", state,
      author: typeof one.author === "string" ? one.author : "", mine: typeof one.mine === "boolean" ? one.mine : null,
    });
  }
  return out;
}

/**
 * The pull requests among `refs` (a space's, in its order) that what was
 * typed finds: digits, with or without "#", anywhere in the number; anything
 * else anywhere in "#number title author state". Nothing typed finds none.
 * @param {Found[]} found @param {string[]} refs @param {string} typed
 * @returns {Found[]}
 */
export function matchPrs(found, refs, typed) {
  const q = typed.trim().toLowerCase();
  if (!q) return [];
  const digits = /^#?(\d+)$/.exec(q)?.[1];
  /** @param {Found} pr */
  const hit = (pr) => (digits ? String(pr.number).includes(digits) : `#${pr.number} ${pr.title} ${pr.author} ${pr.state}`.toLowerCase().includes(q));
  return refs.flatMap((ref) => found.filter((pr) => pr.ref === ref && hit(pr)));
}
