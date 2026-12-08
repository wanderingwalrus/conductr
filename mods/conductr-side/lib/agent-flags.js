// GENERATED from shared/agent-flags.js in the repository this mod is developed in. Edit that file, not this copy.
// @ts-check
// How agents take a model and an effort on their command line, and the last
// choice made in the New agent dialog. Pure.

/** Shared-state key: the last agent, model and effort picked in the New agent dialog. */
export const LAST_KEY = "new-agent.last";
/** The choice that adds no flag: the agent's own default. */
export const DEFAULT = "default";

/**
 * @typedef {object} AgentFlags
 * @property {(model: string) => string[]} [model]
 * @property {(effort: string) => string[]} [effort]
 * @property {(task: string) => string[]} [task] how it takes a first message,
 *   when Herdr's way (the message as a trailing word) means something else to it
 */
/** @type {Record<string, AgentFlags>} */
const FLAGS = {
  claude: { model: (m) => ["--model", m], effort: (e) => ["--effort", e] },
  codex: { model: (m) => ["-m", m], effort: (e) => ["-c", `model_reasoning_effort="${e}"`] },
  // A trailing word is the folder opencode opens, not a message.
  opencode: { model: (m) => ["-m", m], task: (t) => ["--prompt", t] },
  gemini: { model: (m) => ["-m", m] },
  // agy's --prompt runs one turn and quits; -i keeps the session open.
  antigravity: { model: (m) => ["--model", m], effort: (e) => ["--effort", e], task: (t) => ["-i", t] },
};

/**
 * The agent a program key is a flavour of ("claude-alt" is claude), else the key.
 * @param {string} key
 */
export function agentKind(key) {
  return Object.keys(FLAGS).find((k) => key === k || key.startsWith(`${k}-`) || key.startsWith(`${k}_`)) ?? key;
}

/** @param {string} key @returns {AgentFlags} */
export function flagsFor(key) {
  return FLAGS[agentKind(key)] ?? {};
}

/**
 * `run` with the flags for a model and an effort. A missing or DEFAULT choice,
 * or one the agent has no flag for, adds nothing.
 * @param {string[]} run
 * @param {string} key the agent's program key
 * @param {{ model?: string | null, effort?: string | null }} choice
 * @returns {string[]}
 */
export function launchArgv(run, key, { model, effort }) {
  const flags = flagsFor(key);
  return [
    ...run,
    ...(model && model !== DEFAULT && flags.model ? flags.model(model) : []),
    ...(effort && effort !== DEFAULT && flags.effort ? flags.effort(effort) : []),
  ];
}

/**
 * What to hand `space.new` / `tab.new` for an agent and its first message:
 * the message in the agent's own flag when it has one, else as Herdr's `task`.
 * @param {string[]} argv
 * @param {string} key the agent's program key
 * @param {string} task the first message; "" for none
 * @returns {{ argv: string[], task?: string }}
 */
export function withTask(argv, key, task) {
  if (!task) return { argv };
  const flag = flagsFor(key).task;
  return flag ? { argv: [...argv, ...flag(task)] } : { argv, task };
}

/**
 * The model and effort an agent was started with, read off its argv: flags on
 * their own, or inside a shell's command line. What it doesn't say is absent.
 * @param {readonly string[] | null | undefined} argv
 * @returns {{ model?: string, effort?: string }}
 */
export function modelOf(argv) {
  const words = (argv ?? []).filter((w) => typeof w === "string");
  // A shell's command line is one word: read the flags out of that text.
  const script = /(?:^|\/)(?:sh|bash|zsh|dash|ksh|fish)$/.test(words[0] ?? "") ? words.findIndex((w) => /^-[a-z]*c$/.test(w)) : -1;
  if (script > 0) {
    const line = words[script + 1] ?? "";
    const model = /(?:^|\s)(?:--model|-m)(?:=|\s+)["']?([\w./:[\]-]+)/.exec(line)?.[1];
    const effort = /(?:^|\s)--effort(?:=|\s+)["']?([\w-]+)/.exec(line)?.[1]
      ?? /model_reasoning_effort=\\?["']?([\w-]+)/.exec(line)?.[1];
    return { ...(model ? { model } : {}), ...(effort ? { effort } : {}) };
  }
  // Otherwise a flag is a word of its own: the first message is one word too,
  // and may well talk about `--model`.
  /** @type {string | undefined} */
  let model;
  /** @type {string | undefined} */
  let effort;
  for (let i = 1; i < words.length; i++) {
    const [, name, joined] = /^(--model|-m|--effort)(?:=(.*))?$/.exec(words[i]) ?? [];
    const value = name ? joined ?? words[i + 1] ?? "" : "";
    if (name === "--effort") effort ??= /^[\w-]+$/.exec(value)?.[0];
    else if (name) model ??= /^[\w./:[\]-]+$/.exec(value)?.[0];
    else effort ??= /^model_reasoning_effort=["']?([\w-]+)["']?$/.exec(words[i])?.[1];
  }
  return { ...(model ? { model } : {}), ...(effort ? { effort } : {}) };
}

/**
 * @typedef {object} LastChoice
 * @property {string | null} agent
 * @property {Record<string, string>} model  agent key -> model
 * @property {Record<string, string>} effort agent key -> effort
 */

/** @param {unknown} v @returns {Record<string, string>} */
function stringMap(v) {
  if (typeof v !== "object" || v === null || Array.isArray(v)) return {};
  return Object.fromEntries(Object.entries(v).filter(([, value]) => typeof value === "string"));
}

/**
 * The last choice from whatever is stored; anything malformed reads as unset.
 * @param {unknown} raw
 * @returns {LastChoice}
 */
export function parseLast(raw) {
  const v = /** @type {Record<string, unknown>} */ (typeof raw === "object" && raw !== null ? raw : {});
  return { agent: typeof v.agent === "string" ? v.agent : null, model: stringMap(v.model), effort: stringMap(v.effort) };
}
