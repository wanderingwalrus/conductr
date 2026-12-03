// @ts-check
// What to remember about each Claude terminal, and which to resume. Pure:
// main.js gathers the facts and carries out the plan.
//
// A reboot ends herdr-core, and core gives each kept terminal back as a plain
// shell. So while Claude runs, its session is written on its terminal as a
// core label, stamped with when that core started. A label from an older core
// on a terminal that is now only a shell is a session the reboot took: resume
// it. A label from this core on a shell is a session you quit: forget it.
//
// herdr-core 0.1.23 can restart a program itself, when the program tells it
// how. claude-hook.sh tells it for each Claude and marks the terminal (MARK).
// So nothing is typed into a shell until the core has had time to bring
// Claude back itself: a little time for any terminal, longer for a marked
// one. A shell still bare after that is one the core didn't restart (opened
// before 0.1.23, no hook, or its restart failed), and is resumed here.

import { UUID, isCwd, parseClaudeSession } from "./lib/claude-session.js";

/**
 * The terminal label: JSON `{ core, session, cwd, flags }`, core being when
 * that core started in unix seconds. Labels from before flags were kept read
 * as `<core>:<session id>:<folder>`, with no flags.
 */
export const LABEL = "claude.resume";

/** The label claude-hook.sh sets: the session id the core was told how to resume. */
export const MARK = "claude.resume.core";

/**
 * How long after the core starts a bare shell is left alone, in seconds: the
 * core may be about to start Claude there. A mark can be missing though the
 * core has a report (the mark is forgotten when Claude is suspended), so an
 * unmarked terminal waits too.
 */
export const SETTLE_S = 20;
/** The same for a marked terminal, where the core is expected to: typing is the last resort. */
export const MARKED_SETTLE_S = 90;

/** Core start times are worked out from its uptime, so they drift a little between reads. */
const SAME_CORE_S = 60;

const CONTROL = /[\x00-\x1F\x7F]/;

/**
 * @typedef {object} Session a Claude conversation, the folder it runs in and how Claude was started
 * @property {string} session
 * @property {string} cwd
 * @property {string[]} flags the start flags worth giving a resumed Claude (see carryFlags)
 */
/** @typedef {Session & { core: number }} Saved what a terminal's label holds */
/**
 * @typedef {object} Term what the plan reads of a terminal
 * @property {string} address
 * @property {"claude" | "shell" | "other"} running what its foreground program is now
 * @property {string | null} label its LABEL value, if any
 * @property {string | null} [mark] its MARK value, if any
 */
/**
 * @typedef {object} Plan
 * @property {{ address: string, value: string }[]} label labels to write
 * @property {string[]} clear terminals whose label (and mark) goes
 * @property {({ address: string } & Session)[]} resume terminals to start Claude in again
 */


// Claude's options by what follows them (`claude --help`). Commander's rules:
// an optional value is the next word unless it starts with "-"; a list takes
// words until one does.
const ONE = new Set(["--agent", "--agents", "--append-system-prompt", "--autocompact", "--debug-file", "--effort",
  "--environment", "--fallback-model", "--input-format", "--json-schema", "--max-budget-usd", "--model", "-n", "--name",
  "--output-format", "--permission-mode", "--permission-prompts", "--plugin-dir", "--plugin-url",
  "--remote-control-session-name-prefix", "--session-id", "--setting-sources", "--settings", "--system-prompt",
  "--system-prompt-snapshot"]);
const MAYBE = new Set(["-d", "--debug", "--cloud", "--from-pr", "--prompt-suggestions", "--remote-control", "-r",
  "--resume", "--teleport", "-w", "--worktree"]);
const LIST = new Set(["--add-dir", "--allowedTools", "--allowed-tools", "--betas", "--disallowedTools",
  "--disallowed-tools", "--file", "--mcp-config", "--tools"]);
const NONE = new Set(["--allow-dangerously-skip-permissions", "--ax-screen-reader", "--bare", "--brief", "--chrome",
  "-c", "--continue", "--dangerously-skip-permissions", "--desktop", "--disable-slash-commands",
  "--exclude-dynamic-system-prompt-sections", "--fork-session", "--forward-subagent-text", "-h", "--help", "--ide",
  "--include-hook-events", "--include-partial-messages", "--no-chrome", "--no-session-persistence", "-p", "--print",
  "--replay-user-messages", "--restricted", "--safe-mode", "--strict-mcp-config", "--tmux", "--verbose", "-v",
  "--version", "--bg", "--background"]);
/**
 * Not carried: they choose or start a session (the resume does that), belong
 * to one-shot or other-place runs, or were already applied when it began (the
 * worktree the folder now is, the name the session keeps).
 */
const DROP = new Set(["-r", "--resume", "-c", "--continue", "--session-id", "--fork-session", "--from-pr",
  "--teleport", "--cloud", "--environment", "-w", "--worktree", "--tmux", "-n", "--name", "--bg", "--background",
  "--desktop", "-p", "--print", "--file", "-h", "--help", "-v", "--version", "--no-session-persistence"]);

/**
 * The flags of a running Claude's command line (`["claude", ...]`) to start
 * its resume with. The first message and options this list doesn't know are
 * left out: an unknown one might take a value, and guessing wrong would hand
 * that value the session id.
 * @param {unknown} argv
 * @returns {string[]}
 */
export function carryFlags(argv) {
  if (!Array.isArray(argv)) return [];
  const words = argv.slice(1).filter((w) => typeof w === "string");
  /** @type {string[]} */
  const out = [];
  for (let i = 0; i < words.length; i++) {
    const word = words[i];
    if (word === "--") break; // the rest is the first message
    if (!word.startsWith("-") || word === "-") continue; // the first message
    const eq = word.indexOf("=");
    const name = eq > 0 ? word.slice(0, eq) : word;
    const known = ONE.has(name) || MAYBE.has(name) || LIST.has(name) || NONE.has(name);
    /** @type {string[]} */
    const taken = [word];
    if (eq < 0 && ONE.has(name)) {
      if (i + 1 >= words.length) continue; // its value is missing: it would take the session id instead
      taken.push(words[++i]);
    }
    else if (eq < 0 && MAYBE.has(name) && i + 1 < words.length && !words[i + 1].startsWith("-")) taken.push(words[++i]);
    else if (LIST.has(name)) while (i + 1 < words.length && !words[i + 1].startsWith("-")) taken.push(words[++i]);
    if (known && !DROP.has(name)) out.push(...taken);
  }
  return out.some((w) => CONTROL.test(w)) ? [] : out;
}

/** @param {unknown} v @returns {v is string[]} */
const isFlags = (v) => Array.isArray(v) && v.every((w) => typeof w === "string" && !CONTROL.test(w));

/**
 * Claude's own record of a running session (`~/.claude/sessions/<pid>.json`),
 * with no flags yet (they come from its command line), or null.
 * @param {unknown} text
 * @returns {Session | null}
 */
export function parseSessionFile(text) {
  const s = parseClaudeSession(text);
  return s && { ...s, flags: [] };
}

/**
 * @param {number} core
 * @param {Session} s
 */
export const formatLabel = (core, s) =>
  JSON.stringify({ core: Math.round(core), session: s.session, cwd: s.cwd, flags: s.flags });

/**
 * A LABEL value, or null for anything else.
 * @param {unknown} value
 * @returns {Saved | null}
 */
export function parseLabel(value) {
  if (typeof value !== "string") return null;
  if (value.startsWith("{")) {
    /** @type {unknown} */
    let data;
    try {
      data = JSON.parse(value);
    } catch {
      return null; // not ours, or cut short: nothing to resume from
    }
    if (!data || typeof data !== "object") return null;
    const { core, session, cwd, flags } = /** @type {Record<string, unknown>} */ (data);
    if (typeof core !== "number" || !Number.isFinite(core) || typeof session !== "string" || !UUID.test(session)) return null;
    if (!isCwd(cwd) || !isFlags(flags)) return null;
    return { core, session, cwd: /** @type {string} */ (cwd), flags };
  }
  // The first shape. The folder is last, so colons in it are fine.
  const m = /^(\d{1,12}):([^:]+):(.+)$/s.exec(value);
  if (!m || !UUID.test(m[2]) || !isCwd(m[3])) return null;
  return { core: Number(m[1]), session: m[2], cwd: m[3], flags: [] };
}

/** @param {string[]} a @param {string[]} b */
const sameFlags = (a, b) => a.length === b.length && a.every((w, i) => w === b[i]);

/**
 * @param {Term[]} terms local terminals
 * @param {Map<string, Session>} sessions terminal address -> the Claude session running there
 * @param {number} core when the running core started, unix seconds
 * @param {number} up how long that core has been up, seconds
 * @returns {Plan}
 */
export function plan(terms, sessions, core, up) {
  /** @type {Plan} */
  const out = { label: [], clear: [], resume: [] };
  for (const t of terms) {
    const saved = parseLabel(t.label);
    const now = sessions.get(t.address);
    if (now) {
      const same = saved && saved.session === now.session && saved.cwd === now.cwd && sameFlags(saved.flags, now.flags) &&
        Math.abs(saved.core - core) <= SAME_CORE_S;
      if (!same) out.label.push({ address: t.address, value: formatLabel(core, now) });
      continue;
    }
    // Claude may be running but not yet readable, or something else has the
    // terminal (an editor, a build): only a bare shell is acted on.
    if (t.running !== "shell") continue;
    if (t.label !== null && !saved) out.clear.push(t.address);
    else if (saved && saved.core < core - SAME_CORE_S) {
      // Any mark counts: after /clear it names a newer session than the label for a few seconds.
      if (!(up >= (t.mark ? MARKED_SETTLE_S : SETTLE_S))) continue;
      out.resume.push({ address: t.address, session: saved.session, cwd: saved.cwd, flags: saved.flags });
      out.clear.push(t.address); // once: a resumed Claude labels itself again
    } else if (saved || t.mark) out.clear.push(t.address); // a session you quit, or a mark left with no label
  }
  return out;
}

/** @param {string} s */
const quote = (s) => `'${s.replaceAll("'", `'\\''`)}'`;

/**
 * The shell line that resumes a session in its folder, started as it was.
 * Flags made of plain characters go as they are, so the line reads naturally.
 * @param {Session} s
 */
export const resumeCommand = (s) => {
  const flags = s.flags.map((w) => (/^[\w@%+=:,./-]+$/.test(w) ? w : quote(w)));
  return ["cd", quote(s.cwd), "&&", "claude", ...flags, "--resume", s.session].join(" ");
};

/**
 * The folder Claude keeps its files in: what `CLAUDE_CONFIG_DIR` says when
 * that is a usable absolute path, else `<home>/.claude`.
 * @param {unknown} configDir the variable's value, as a command printed it
 * @param {string} home
 */
export function claudeDir(configDir, home) {
  const dir = typeof configDir === "string" ? configDir.replace(/\n$/, "") : "";
  return isCwd(dir) ? dir.replace(/\/+$/, "") || "/" : `${home}/.claude`;
}
