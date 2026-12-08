// @ts-check
// A section sorted by what its agents last did: which space comes first, and
// what stays put while the pointer is on the list. Pure: no herdr or gpui
// imports, so it runs under `node --test` (test/side-activity.test.js).

/**
 * What a space's agents last did.
 * @typedef {object} Activity
 * @property {boolean} needs  one of them is waiting on the person
 * @property {number} at      when one last changed state (ms since 1970); 0: not known
 */

/**
 * Each space's activity, from `agents()`. Agents with no space are left out;
 * one with no time (an older core) counts for `needs` only.
 * @param {unknown} agents
 * @returns {Record<string, Activity>}
 */
export function activityBySpace(agents) {
  /** @type {Record<string, Activity>} */
  const out = {};
  for (const a of Array.isArray(agents) ? agents : []) {
    if (typeof a !== "object" || a === null) continue;
    const { space, status, since } = /** @type {Record<string, unknown>} */ (a);
    if (typeof space !== "string" || !space) continue;
    const at = typeof since === "number" && Number.isFinite(since) && since > 0 ? since : 0;
    const was = out[space] ?? { needs: false, at: 0 };
    out[space] = { needs: was.needs || status === "blocked", at: Math.max(was.at, at) };
  }
  return out;
}

/**
 * `units` with the busiest first. A unit is the spaces that move as one (a
 * checkout and the worktrees drawn under it). First the ones waiting on the
 * person, so they never sink under newer news; then by the latest change,
 * newest first; then the ones with no agents, in the order they were. Ties
 * keep the order they were in.
 * @template {{ ids: string[] }} U
 * @param {U[]} units @param {Record<string, Activity>} activity
 * @returns {U[]}
 */
export function byActivity(units, activity) {
  const keyed = units.map((unit, n) => {
    const all = unit.ids.map((id) => activity[id]).filter(Boolean);
    const needs = all.some((x) => x.needs);
    const at = Math.max(0, ...all.map((x) => x.at));
    return { unit, n, tier: needs ? 0 : at > 0 ? 1 : 2, at };
  });
  keyed.sort((a, b) => a.tier - b.tier || b.at - a.at || a.n - b.n);
  return keyed.map((k) => k.unit);
}

/**
 * The order to keep showing while rows must not move (the pointer is on the
 * list): what was shown, without what has gone, then anything new.
 * @param {string[]} shown the order last drawn @param {string[]} next the order wanted now
 * @returns {string[]}
 */
export function heldOrder(shown, next) {
  const wanted = new Set(next);
  const kept = shown.filter((id) => wanted.has(id));
  return [...kept, ...next.filter((id) => !kept.includes(id))];
}
