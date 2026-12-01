// @ts-check
// Copying the conversation of the tab the dialog was opened from into the new
// agent. Pure: main.js finds the session and runs the commands.
//
// "full" forks the conversation, so the new agent starts as an exact copy of
// it. Only the same agent can read it. "compacted" asks a hidden fork of it
// for a handoff and starts the new agent with that text, so any agent can
// take it. Neither touches the old tab, and either works while it is busy (it
// then copies what it has so far).

import { agentKind } from "./lib/agent-flags.js";
import { UUID } from "./lib/claude-session.js";

/** localStorage: `{ on: boolean, mode: "compacted" | "full" }`, the copy choice last made. */
export const CARRY_KEY = "new-agent.carry";

/** @typedef {"compacted" | "full"} Mode */
/** @typedef {"claude" | "codex"} SourceKind an agent whose conversation can be copied */
/**
 * @typedef {object} Source the conversation in the tab the dialog opened from
 * @property {SourceKind} kind
 * @property {string} key its program key
 * @property {string} id its session id
 * @property {string[]} argv the command line it runs
 * @property {string} [cwd] the folder its conversation belongs to, where the agent keeps conversations by folder (Claude)
 */

/** @type {Record<SourceKind, string>} */
const NAMES = { claude: "Claude", codex: "Codex" };

/** What the hidden fork is asked for. */
export const HANDOFF = "Write a handoff for another coding agent who will continue this work in a new session. "
  + "Cover the goal, what is done, what is left, the key files, decisions and anything that was tried and failed. "
  + "Plain text, under 400 words. Don't do any of the work, and don't ask questions.";

/** @param {SourceKind} kind its name, for people */
export const nameOf = (kind) => NAMES[kind];

/** @param {string} key a program key @returns {SourceKind | null} */
export function sourceKind(key) {
  const kind = agentKind(key);
  return kind === "claude" || kind === "codex" ? kind : null;
}

/** @param {unknown} text @returns {unknown} */
function json(text) {
  try {
    return JSON.parse(String(text));
  } catch {
    return null; // not JSON: read as nothing
  }
}

/** @param {unknown} v @returns {Record<string, unknown>} */
const obj = (v) => (typeof v === "object" && v !== null && !Array.isArray(v) ? /** @type {Record<string, unknown>} */ (v) : {});

/**
 * The stored copy choice; anything malformed reads as off and compacted.
 * @param {unknown} text @returns {{ on: boolean, mode: Mode }}
 */
export function parseCarry(text) {
  const v = obj(json(text));
  return { on: v.on === true, mode: v.mode === "full" ? "full" : "compacted" };
}

/**
 * The foreground process of `hc get <t> --json`: its process id and command line.
 * @param {unknown} text @returns {{ pid: number, argv: string[] } | null}
 */
export function parseForeground(text) {
  const fg = obj(obj(json(text)).foreground);
  const pid = fg.pid;
  if (typeof pid !== "number" || !Number.isInteger(pid) || pid <= 0) return null;
  const argv = Array.isArray(fg.argv) ? fg.argv.filter((a) => typeof a === "string") : [];
  return { pid, argv };
}

/**
 * Prints the first line of each session file a Codex process wrote to, newest
 * first. `sh -c CODEX_THREADS sh <pid>`. Codex logs each line with its process
 * id and thread; the session file's first line says whether that thread is the
 * conversation itself or one of its helpers. It stops at the first that looks
 * like the conversation, so a process with many helpers costs little.
 */
export const CODEX_THREADS = `
pid="$1"; dir="\${CODEX_HOME:-$HOME/.codex}"
case "$pid" in ''|*[!0-9]*) exit 0;; esac
db=$(ls -t "$dir"/logs_*.sqlite 2>/dev/null | head -1)
[ -n "$db" ] || exit 0
sqlite3 "file:$db?mode=ro" "select thread_id from logs where process_uuid like 'pid:$pid:%' and thread_id is not null group by thread_id order by max(ts) desc limit 200" |
while read -r id; do
  case "$id" in ''|*[!0-9a-f-]*) continue;; esac
  f=$(find "$dir/sessions" -name "*$id.jsonl" 2>/dev/null | head -1)
  [ -n "$f" ] || continue
  line=$(head -1 "$f")
  printf '%s\n' "$line"
  case "$line" in *'"source":"'*) exit 0;; esac
done
exit 0
`;

/**
 * The conversation CODEX_THREADS found: the newest thread Codex started
 * itself (`source` a word such as "cli"), not a helper (`source` an object).
 * @param {unknown} stdout @returns {string | null}
 */
export function parseCodexThreads(stdout) {
  for (const line of String(stdout ?? "").split("\n")) {
    const p = obj(obj(json(line)).payload);
    if (typeof p.id === "string" && UUID.test(p.id) && typeof p.source === "string") return p.id;
  }
  return null;
}

/**
 * Why copying can't be done, or null when it can.
 * @param {{ source: Source | null, missing: string, remote: boolean }} o
 *   missing: why there is no source, while there is none
 * @returns {string | null}
 */
export function copyBlocked({ source, missing, remote }) {
  if (remote) return "Copying context works on this computer only.";
  return source ? null : missing;
}

/**
 * Why a full copy can't go to the agent `target`, or null when it can.
 * @param {Source | null} source @param {string} target its program key @param {string} name its name, for people
 */
export function fullBlocked(source, target, name) {
  if (!source || sourceKind(target) === source.kind) return null;
  const from = NAMES[source.kind];
  return `Full copies only to ${from}: ${name} can't read a ${from} conversation. Compacted hands it a summary instead.`;
}

/**
 * The new agent's command line, forking the source's conversation. `argv` is
 * the new agent's own (the same kind as the source's); top-level flags may
 * come before Codex's `fork`.
 * @param {string[]} argv @param {Source} source
 */
export function forkArgv(argv, source) {
  return source.kind === "codex" ? [...argv, "fork", source.id] : [...argv, "--resume", source.id, "--fork-session"];
}

/**
 * The command that prints a handoff from a hidden fork of the source's
 * conversation and keeps nothing. `argv` starts the source's agent. The fork
 * may only read: it holds a conversation that was in the middle of work, and
 * nobody is watching it.
 * @param {string[]} argv @param {Source} source
 */
export function handoffArgv(argv, source) {
  return source.kind === "codex"
    ? [...argv, "exec", "--skip-git-repo-check", "--ephemeral", "-s", "read-only", "fork", source.id, HANDOFF]
    : [...argv, "-p", "--permission-mode", "plan", "--resume", source.id, "--fork-session", "--no-session-persistence", HANDOFF];
}

/**
 * `sh -c HELD sh <name> <command…>` runs the command with its process id
 * written first to a file of that name in the temporary folder, so that
 * `sh -c STOP sh <name>` can end it: Cancel has no other hold on a hidden fork.
 * STOP also removes the file, and does nothing when it holds no process id.
 */
export const HELD = 'f="${TMPDIR:-/tmp}/$1"; shift; printf %s "$$" > "$f" && exec "$@"';
export const STOP = 'f="${TMPDIR:-/tmp}/$1"; pid=$(cat "$f" 2>/dev/null); rm -f "$f"; '
  + 'case "$pid" in ""|*[!0-9]*) exit 0;; esac; kill "$pid" 2>/dev/null; exit 0';
/** `sh -c DROP sh <name>` removes HELD's file once its command has ended by itself. */
export const DROP = 'rm -f "${TMPDIR:-/tmp}/$1"';

/**
 * A name for HELD's file that no other handoff has: only letters, digits, "-" and ".".
 * @param {number} now ms since the epoch @param {number} random 0 to 1
 */
export function heldName(now, random) {
  const n = Number.isFinite(random) ? Math.abs(random) : 0;
  return `conductr-handoff-${Number.isFinite(now) ? Math.floor(now) : 0}-${n.toString(36).replace(/[^a-z0-9]/g, "").slice(0, 10) || "0"}.pid`;
}

/**
 * How long something has run, as a clock: 0:07, 1:23, 12:00.
 * @param {number} ms
 */
export function clock(ms) {
  const s = Math.max(0, Math.floor(Number.isFinite(ms) ? ms / 1000 : 0));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/**
 * The new agent's first message: the handoff, then what was typed.
 * @param {string} handoff @param {string} task @param {SourceKind} from
 */
export function withHandoff(handoff, task, from) {
  const head = `This carries on from another ${NAMES[from]} session. Its handoff:\n\n${handoff.trim()}`;
  return task ? `${head}\n\n---\n\n${task}` : `${head}\n\n---\n\nRead the handoff, check the current state, then say what you'd do next.`;
}
