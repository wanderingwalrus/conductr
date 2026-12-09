// @ts-check
// What the end of a space's row says about its agents: which status it speaks
// up about, and how long that has been so. A space with no agents says nothing.

/** @typedef {"working" | "blocked" | "done"} Mark */

/** The statuses a row marks. */
const MARKS = /** @type {const} */ (["blocked", "working", "done"]);

/**
 * @param {unknown} status a space's status as Herdr reports it
 * @returns {Mark | null} what the row shows; null for idle, none or anything unknown
 */
export function markOf(status) {
  return MARKS.find((m) => m === status) ?? null;
}

/**
 * Which status speaks for a space; anything unknown ranks with no agent at
 * all. Herdr puts done above working: here a running agent shows until every
 * one has stopped, so a finished tab never hides one still at work.
 */
const RANK = /** @type {Record<string, number>} */ ({ blocked: 4, working: 3, done: 2, idle: 1 });

/**
 * Each space's status by that ranking, from `agents()`.
 * @param {unknown} agents
 * @returns {Record<string, string>} space id -> status; a space with no agents is left out
 */
export function statusBySpace(agents) {
  /** @type {Record<string, string>} */
  const out = {};
  for (const a of Array.isArray(agents) ? agents : []) {
    if (typeof a !== "object" || a === null) continue;
    const { space, status } = /** @type {Record<string, unknown>} */ (a);
    if (typeof space !== "string" || !space || typeof status !== "string" || !RANK[status]) continue;
    if (RANK[status] > (RANK[out[space]] ?? 0)) out[space] = status;
  }
  return out;
}

/**
 * When each space's most urgent agents got into the state they are in, from
 * `agents()`. Where one needs you, the one that has waited longest counts;
 * otherwise the one that changed last. A space whose agents give no time
 * (an older core) is left out.
 * @param {unknown} agents
 * @returns {Record<string, number>} space id -> ms since 1970
 */
export function sinceBySpace(agents) {
  /** @type {Record<string, { rank: number, at: number }>} */
  const best = {};
  for (const a of Array.isArray(agents) ? agents : []) {
    if (typeof a !== "object" || a === null) continue;
    const { space, status, since } = /** @type {Record<string, unknown>} */ (a);
    const rank = typeof status === "string" ? RANK[status] ?? 0 : 0;
    if (typeof space !== "string" || !rank || typeof since !== "number" || !Number.isFinite(since)) continue;
    const was = best[space];
    const sooner = rank === RANK.blocked ? since < was?.at : since > was?.at;
    if (!was || rank > was.rank || (rank === was.rank && sooner)) best[space] = { rank, at: since };
  }
  return Object.fromEntries(Object.entries(best).map(([space, b]) => [space, b.at]));
}

/**
 * A length of time as the agents list writes it: "<1m", "12m", "3h", "2d".
 * @param {unknown} ms
 * @returns {string} "" for anything that isn't a length of time
 */
export function ageText(ms) {
  if (typeof ms !== "number" || !Number.isFinite(ms)) return "";
  const minutes = Math.floor(Math.max(0, ms) / 60000);
  if (minutes < 1) return "<1m";
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  return hours < 24 ? `${hours}h` : `${Math.floor(hours / 24)}d`;
}
