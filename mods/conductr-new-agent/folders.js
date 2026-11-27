// @ts-check
// The folders the New agent dialog offers to start in: how they are named, and
// the list of recent ones. Pure.

/** How many recent folders are kept. */
export const KEEP = 10;

/**
 * A path with the home folder as "~".
 * @param {string} dir @param {string} home
 */
export function tilde(dir, home) {
  if (dir === home) return "~";
  return dir.startsWith(`${home}/`) ? `~/${dir.slice(home.length + 1)}` : dir;
}

/** @param {string} dir */
export const lastPart = (dir) => dir.replace(/\/+$/, "").split("/").pop() || dir;

/**
 * Each folder by its last part, or by its whole path when another shares it.
 * @param {string[]} dirs @param {string} home
 */
export function labels(dirs, home) {
  /** @type {Map<string, number>} */
  const count = new Map();
  for (const d of dirs) count.set(lastPart(d), (count.get(lastPart(d)) ?? 0) + 1);
  return dirs.map((d) => (count.get(lastPart(d)) > 1 ? tilde(d, home) : lastPart(d)));
}

/**
 * The recent folders from whatever is stored (a JSON list of paths).
 * @param {string | null} text
 * @returns {string[]}
 */
export function parseRecent(text) {
  try {
    const list = JSON.parse(text ?? "[]");
    return Array.isArray(list) ? list.filter((x) => typeof x === "string" && x) : [];
  } catch {
    return [];
  }
}

/**
 * `recent` with `dir` newest, once, cut to KEEP.
 * @param {string[]} recent @param {string} dir
 */
export function remembered(recent, dir) {
  return [dir, ...recent.filter((x) => x !== dir)].slice(0, KEEP);
}

/**
 * The main checkout a `git rev-parse --git-common-dir` answer belongs to, or
 * null when it is not a plain one (a bare repo).
 * @param {string} commonDir
 */
export function checkoutOf(commonDir) {
  const dir = commonDir.trim();
  return dir.endsWith("/.git") ? dir.slice(0, -"/.git".length) : null;
}
