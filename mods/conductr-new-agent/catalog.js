// @ts-check
// Looks up what each agent offers on this computer:
//   claude    its model aliases (below), and its configured default
//   codex     ~/.codex/models_cache.json, each model with its own effort levels
//   opencode  `opencode models` (no effort: it takes no such flag)
//   antigravity  `agy models`, each model with the effort levels it lists
// Anything else offers nothing, so the dialog shows only "default".
// models.json beside this file adds or replaces entries, by agent key:
//   { "gemini": { "models": ["a", "b"], "efforts": ["low", "high"] } }

import { appHome, exec, home, readTextFile } from "herdr";
import { agentKind } from "./lib/agent-flags.js";
import { NOTHING, antigravityModels, claudePreferred, codexModels, codexPreferred, opencodeModels, parseJson, withOverrides } from "./choice.js";

/** @typedef {import("./choice.js").Catalog} Catalog */

/** This mod's folder under the app home: where models.json is looked for. */
const MOD_DIR = "mods/conductr-new-agent";

/**
 * A file's text, or null when it isn't there or can't be read.
 * @param {string} path
 * @returns {Promise<string | null>}
 */
async function read(path) {
  try {
    return await readTextFile(path);
  } catch {
    return null;
  }
}

/** @type {Record<string, () => Promise<Catalog>>} */
const FINDERS = {
  claude: async () => ({
    models: ["fable", "opus", "sonnet", "haiku"].map((id) => ({ id })),
    efforts: ["low", "medium", "high", "xhigh", "max"],
    preferred: claudePreferred(await read(`${home()}/.claude/settings.json`)),
  }),
  codex: async () => ({
    models: codexModels(await read(`${home()}/.codex/models_cache.json`)),
    efforts: ["low", "medium", "high"],
    preferred: codexPreferred(await read(`${home()}/.codex/config.toml`)),
  }),
  opencode: async () => {
    // The login shell, so opencode is found wherever the person installed it.
    const r = await exec("/bin/sh", ["-c", 'exec "${SHELL:-/bin/sh}" -lc "opencode models"'], { timeout: 20_000 });
    return { models: r.code === 0 ? opencodeModels(r.stdout) : [], efforts: [] };
  },
  antigravity: async () => {
    // Signed out, it prints a sign-in hint and exits 0: that parses as no models.
    const r = await exec("/bin/sh", ["-c", 'exec "${SHELL:-/bin/sh}" -lc "agy models"'], { timeout: 20_000 });
    return { models: r.code === 0 ? antigravityModels(r.stdout) : [], efforts: [] };
  },
};

/**
 * What the agent offers. Never rejects: an agent whose lookup fails offers
 * nothing, and the dialog still starts it with its own default.
 * @param {string} key the agent's program key
 * @returns {Promise<Catalog>}
 */
export async function catalogFor(key) {
  let found = NOTHING;
  try {
    found = (await FINDERS[agentKind(key)]?.()) ?? NOTHING;
  } catch (e) {
    console.log(`conductr-new-agent: couldn't list ${key}'s models: ${e instanceof Error ? e.message : e}`);
  }
  const mine = parseJson(await read(`${appHome()}/${MOD_DIR}/models.json`));
  return withOverrides(found, mine && typeof mine === "object" ? /** @type {Record<string, unknown>} */ (mine)[key] : null);
}
