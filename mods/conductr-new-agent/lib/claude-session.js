// GENERATED from shared/claude-session.js in the repository this mod is developed in. Edit that file, not this copy.
// @ts-check
// Claude's own record of a running session: `~/.claude/sessions/<pid>.json`,
// one file per Claude process. Pure.

/** A session id, as Claude and Codex write them. */
export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CONTROL = /[\x00-\x1F\x7F]/;

/** @param {unknown} v a folder: absolute, with nothing a shell line could be broken by */
export const isCwd = (v) => typeof v === "string" && v.startsWith("/") && !CONTROL.test(v);

/**
 * The session a process file names and the folder it runs in, or null.
 * @param {unknown} text
 * @returns {{ session: string, cwd: string } | null}
 */
export function parseClaudeSession(text) {
  if (typeof text !== "string") return null;
  /** @type {unknown} */
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    return null; // half-written or not Claude's: there is no session to go by
  }
  if (!data || typeof data !== "object") return null;
  const { sessionId, cwd } = /** @type {Record<string, unknown>} */ (data);
  if (typeof sessionId !== "string" || !UUID.test(sessionId) || !isCwd(cwd)) return null;
  return { session: sessionId, cwd: /** @type {string} */ (cwd) };
}
