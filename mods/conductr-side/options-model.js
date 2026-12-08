// @ts-check
// Conductr's own choices under Settings > Look, as the layout declares them
// in its `options` (layouts/conductr.json). A layout that declares none, or an
// older one, reads as the defaults here.

/**
 * @typedef {object} Options
 * @property {"age" | "counts"} rowEnd what a space's row ends in: how long its agents have been as they are, or ahead/behind
 * @property {boolean} prLines a line under a space for each pull request tracked on it
 * @property {number} prLinesShown lines shown before "+N more"; Infinity for all
 * @property {boolean} nestWorktrees worktree spaces are moved under their main checkout's
 */

/** @type {Options} */
export const DEFAULTS = { rowEnd: "age", prLines: true, prLinesShown: 5, nestWorktrees: false };

/** `pr_lines_shown`'s values in the layout, and how many lines each means. */
const SHOWN = /** @type {Record<string, number>} */ ({ "3": 3, "5": 5, "8": 8, all: Infinity });

/**
 * @param {unknown} raw layoutOptions()
 * @returns {Options}
 */
export function parseOptions(raw) {
  const o = typeof raw === "object" && raw !== null && !Array.isArray(raw) ? /** @type {Record<string, unknown>} */ (raw) : {};
  const shown = typeof o.pr_lines_shown === "string" && Object.hasOwn(SHOWN, o.pr_lines_shown) ? SHOWN[o.pr_lines_shown] : DEFAULTS.prLinesShown;
  return {
    rowEnd: o.row_end === "counts" ? "counts" : DEFAULTS.rowEnd,
    prLines: typeof o.pr_lines === "boolean" ? o.pr_lines : DEFAULTS.prLines,
    prLinesShown: shown,
    nestWorktrees: typeof o.nest_worktrees === "boolean" ? o.nest_worktrees : DEFAULTS.nestWorktrees,
  };
}
