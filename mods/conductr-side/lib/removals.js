// GENERATED from shared/removals.js in the repository this mod is developed in. Edit that file, not this copy.
// @ts-check
// Worktrees waiting to be removed. The Remove worktree dialog checks one,
// closes its space and leaves it here; the spaces list, which outlives the
// dialog, does the slow part (conductr-side removals.js) so nobody waits on it.

/**
 * Shared-state key. Stored as [{ top, main, on, force, terminals: [address],
 * claude: { pid, start } | null }]: emptied by the spaces list as it takes them.
 */
export const REMOVALS_KEY = "worktree.removals";

/** The command that tells the spaces list there is one to take (`conductr-side.<this>`). */
export const REMOVALS_COMMAND = "remove-worktrees";

/**
 * @typedef {object} Removal
 * @property {string} top   the worktree's folder
 * @property {string} main  its repo's main checkout, where git is asked to remove it
 * @property {string | null} on  the machine both are on; null: this one
 * @property {boolean} force  it has changes or submodules the person was already warned about
 * @property {string[]} terminals  its space's terminals, which must have stopped first
 * @property {{ pid: number, start: string } | null} claude  the Claude session whose lock it carries
 */

/** @param {unknown} v @returns {v is Record<string, unknown>} */
const isRecord = (v) => typeof v === "object" && v !== null && !Array.isArray(v);

/**
 * The removals in whatever is stored: anything that isn't one is left out.
 * @param {unknown} stored
 * @returns {Removal[]}
 */
export function parseRemovals(stored) {
  /** @type {Removal[]} */
  const out = [];
  for (const job of Array.isArray(stored) ? stored : []) {
    if (!isRecord(job) || typeof job.top !== "string" || !job.top || typeof job.main !== "string" || !job.main) continue;
    const c = job.claude;
    out.push({
      top: job.top,
      main: job.main,
      on: typeof job.on === "string" && job.on ? job.on : null,
      force: job.force === true,
      terminals: (Array.isArray(job.terminals) ? job.terminals : []).filter((t) => typeof t === "string"),
      claude: isRecord(c) && typeof c.pid === "number" && Number.isSafeInteger(c.pid) && c.pid > 0 && typeof c.start === "string"
        ? { pid: c.pid, start: c.start } : null,
    });
  }
  return out;
}
