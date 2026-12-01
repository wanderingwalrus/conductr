// @ts-check
// Which agent status a space's row speaks up about. A space with only idle
// agents, or none, says nothing: its row keeps its ahead/behind counts.

/** @typedef {"working" | "blocked" | "done"} Mark */

/** The statuses a row shows, in the order Herdr ranks them. */
const MARKS = /** @type {const} */ (["blocked", "done", "working"]);

/**
 * @param {unknown} status a space's status as Herdr reports it
 * @returns {Mark | null} what the row shows; null for idle, none or anything unknown
 */
export function markOf(status) {
  return MARKS.find((m) => m === status) ?? null;
}
