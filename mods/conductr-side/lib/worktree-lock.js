// GENERATED from shared/worktree-lock.js in the repository this mod is developed in. Edit that file, not this copy.
// @ts-check
// Claude Code locks a worktree it opens with `claude session <name> (pid N
// start <date>)` and doesn't always unlock it when the session ends. Such a
// lock only means something while that process lives. The Remove worktree
// dialog reads the lock; the spaces list, which does the removing, checks it.

/**
 * The process behind a Claude session lock, or null for any other lock.
 * @param {unknown} reason the text after `locked ` in `git worktree list --porcelain`
 * @returns {{ pid: number, start: string } | null}
 */
export function claudeLock(reason) {
  if (typeof reason !== "string") return null;
  const m = /^claude session .* \(pid (\d+) start ([^)]+)\)$/.exec(reason.trim());
  if (!m) return null;
  const pid = Number(m[1]);
  return Number.isSafeInteger(pid) && pid > 0 ? { pid, start: m[2].trim() } : null;
}

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

/**
 * When a `ps -o lstart=` date in the C locale says, as if it were UTC, in
 * ms: "Mon Nov 30 02:50:53 2026", or with the day before the month. NaN for
 * anything else.
 * @param {string} text
 */
function started(text) {
  const m = /^\w+\s+(?:([A-Za-z]{3})\s+(\d{1,2})|(\d{1,2})\s+([A-Za-z]{3}))\s+(\d{2}):(\d{2}):(\d{2})\s+(\d{4})$/.exec(text.trim());
  if (!m) return NaN;
  const month = MONTHS.indexOf((m[1] ?? m[4]).toLowerCase());
  if (month < 0) return NaN;
  return Date.UTC(Number(m[8]), month, Number(m[2] ?? m[3]), Number(m[5]), Number(m[6]), Number(m[7]));
}

/** How far apart two readings of one process's start may be: ps rounds to the second. */
const SAME_START_MS = 2000;

/** How ps must be run for its date to read as the lock's does: Claude writes UTC in the C locale. */
export const PS_ENV = ["LC_ALL=C", "TZ=UTC"];

/**
 * Whether the lock's process is gone, from `env LC_ALL=C TZ=UTC ps -p <pid>
 * -o lstart=` (PS_ENV: without it ps prints local time in the person's
 * language, which never matches). ps exits 1 with nothing printed when no
 * such process exists. A live process that started at another time is a
 * reused pid, so the session is gone too. Removing a worktree a live session
 * holds loses work, so anything that can't be read for certain keeps the lock.
 * @param {{ start: string }} lock
 * @param {{ code: unknown, stdout: unknown, stderr: unknown }} ps
 */
export function lockIsStale(lock, ps) {
  const out = typeof ps.stdout === "string" ? ps.stdout.trim() : "";
  const err = typeof ps.stderr === "string" ? ps.stderr.trim() : "";
  if (ps.code === 1 && !out && !err) return true;
  if (ps.code !== 0 || !out) return false; // ps failed some other way: assume it lives
  const [now, then] = [started(out), started(lock.start)];
  if (Number.isNaN(now) || Number.isNaN(then)) return false; // a date that can't be read: assume it lives
  return Math.abs(now - then) > SAME_START_MS;
}
