// @ts-check
// What the New agent dialog offers and what it settles on: each agent's models
// and effort levels, and the model and effort chosen from them. Pure.

import { DEFAULT } from "./lib/agent-flags.js";

/**
 * @typedef {object} Model
 * @property {string} id         what goes on the command line
 * @property {string} [name]     what the chip says, when not the id
 * @property {string[]} [efforts] the effort levels this model takes, when it says
 * @property {string} [effort]   the level it uses when none is given
 */
/**
 * @typedef {object} Catalog what one agent offers
 * @property {Model[]} models
 * @property {string[]} efforts the agent's effort levels, for a model that lists none
 * @property {{ model?: string, effort?: string }} [preferred] the agent's own configured default
 */

/** @type {Catalog} */
export const NOTHING = { models: [], efforts: [] };

/** @param {unknown} v @returns {v is Record<string, unknown>} */
const isRecord = (v) => typeof v === "object" && v !== null && !Array.isArray(v);
/** @param {unknown} v @returns {string[]} */
const strings = (v) => (Array.isArray(v) ? v.filter((x) => typeof x === "string") : []);
/** @param {unknown} v */
const stringOrNone = (v) => (typeof v === "string" && v ? v : undefined);

/**
 * JSON, or null when it isn't.
 * @param {string | null | undefined} text
 * @returns {unknown}
 */
export function parseJson(text) {
  try {
    return text ? JSON.parse(text) : null;
  } catch {
    return null;
  }
}

/**
 * Claude Code's configured default, from ~/.claude/settings.json.
 * @param {string | null} text
 */
export function claudePreferred(text) {
  const s = parseJson(text);
  return isRecord(s) ? { model: stringOrNone(s.model), effort: stringOrNone(s.effortLevel) } : {};
}

/**
 * Codex's configured default: the top-level `model` and
 * `model_reasoning_effort` of ~/.codex/config.toml (before its first table).
 * @param {string | null} text
 */
export function codexPreferred(text) {
  const top = (text ?? "").split(/^\[/m)[0];
  /** @param {string} key */
  const get = (key) => new RegExp(`^${key}\\s*=\\s*"([^"]+)"`, "m").exec(top)?.[1];
  return { model: get("model"), effort: get("model_reasoning_effort") };
}

/**
 * Codex's models from ~/.codex/models_cache.json: the listed ones, in its own
 * order, each with its own effort levels.
 * @param {string | null} text
 * @returns {Model[]}
 */
export function codexModels(text) {
  const cache = parseJson(text);
  const all = isRecord(cache) && Array.isArray(cache.models) ? cache.models.filter(isRecord) : [];
  return all
    .filter((m) => m.visibility === "list" && typeof m.slug === "string")
    .sort((a, b) => (Number(a.priority) || 0) - (Number(b.priority) || 0))
    .map((m) => ({
      id: /** @type {string} */ (m.slug),
      name: stringOrNone(m.display_name),
      efforts: (Array.isArray(m.supported_reasoning_levels) ? m.supported_reasoning_levels : [])
        .flatMap((level) => (isRecord(level) && typeof level.effort === "string" ? [level.effort] : [])),
      effort: stringOrNone(m.default_reasoning_level),
    }));
}

/**
 * The model ids `opencode models` prints: one "provider/model" per line.
 * @param {string} stdout
 * @returns {Model[]}
 */
export function opencodeModels(stdout) {
  return stdout.split("\n").map((line) => line.trim()).filter((line) => /^[\w.-]+\/\S+$/.test(line)).map((id) => ({ id }));
}

/** agy's effort levels, lowest first: the order its effort chips go in. */
const AGY_EFFORTS = ["low", "medium", "high", "xhigh", "max"];

/**
 * The models `agy models` prints, one "id<TAB>name" per line. It lists each
 * effort as its own model ("gemini-4-neon-high", "Gemini 4 Neon (High)"), but
 * takes the plain id with --effort and refuses the two together, so each
 * family becomes one model with those levels. An id without a level suffix
 * stays as it is, taking no effort.
 * @param {string} stdout
 * @returns {Model[]}
 */
export function antigravityModels(stdout) {
  /** @type {Map<string, Model>} */
  const byId = new Map();
  for (const line of stdout.split("\n")) {
    const [rawId, rawName] = line.split("\t");
    const id = rawId?.trim() ?? "";
    if (!/^[\w.-]+$/.test(id) || rawName === undefined) continue;
    const name = rawName.trim();
    const level = AGY_EFFORTS.find((e) => id.endsWith(`-${e}`));
    if (!level) {
      if (!byId.has(id)) byId.set(id, { id, ...(name ? { name } : {}), efforts: [] });
      continue;
    }
    const base = id.slice(0, -level.length - 1);
    const model = byId.get(base) ?? { id: base, name: name.replace(/\s*\([^)]*\)\s*$/, "") || undefined, efforts: [] };
    if (!model.efforts?.includes(level)) model.efforts = [...(model.efforts ?? []), level];
    byId.set(base, model);
  }
  return [...byId.values()].map((m) => ({
    ...m,
    efforts: AGY_EFFORTS.filter((e) => m.efforts?.includes(e)),
  }));
}

/**
 * A catalog with the person's own models.json entry for the agent over it:
 * `models` (ids, or { id, name?, efforts?, effort? }) and `efforts` each replace
 * the found ones. Anything malformed in it is skipped.
 * @param {Catalog} found
 * @param {unknown} mine the entry for this agent, if any
 * @returns {Catalog}
 */
export function withOverrides(found, mine) {
  if (!isRecord(mine)) return found;
  /** @type {Catalog} */
  const out = { ...found };
  if (Array.isArray(mine.models)) {
    out.models = mine.models.flatMap((m) => {
      if (typeof m === "string" && m) return [{ id: m }];
      if (!isRecord(m) || typeof m.id !== "string" || !m.id) return [];
      return [{
        id: m.id,
        name: stringOrNone(m.name),
        ...(Array.isArray(m.efforts) ? { efforts: strings(m.efforts) } : {}),
        effort: stringOrNone(m.effort),
      }];
    });
  }
  if (Array.isArray(mine.efforts)) out.efforts = strings(mine.efforts);
  return out;
}

/**
 * The model to start with. An agent that always names its model ("explicit")
 * gets the remembered one, else its own configured default, else its first;
 * null until its catalog is in, or when it lists none. Any other agent gets
 * the remembered one, or DEFAULT when that is unset or no longer listed.
 * @param {boolean} explicit
 * @param {string | undefined} remembered
 * @param {Catalog | undefined} catalog
 * @returns {string | null}
 */
export function chosenModel(explicit, remembered, catalog) {
  /** @param {string | undefined} id */
  const listed = (id) => Boolean(id) && catalog.models.some((m) => m.id === id);
  if (!explicit) return remembered && (!catalog || listed(remembered)) ? remembered : DEFAULT;
  if (!catalog) return null;
  if (listed(remembered)) return remembered;
  if (listed(catalog.preferred?.model)) return catalog.preferred.model;
  return catalog.models[0]?.id ?? null;
}

/**
 * The effort levels on offer: the chosen model's own when it says, else the
 * agent's; none for an agent that takes no effort flag.
 * @param {Catalog | undefined} catalog
 * @param {string | null} model
 * @param {boolean} takesEffort
 * @returns {string[]}
 */
export function effortsOn(catalog, model, takesEffort) {
  if (!catalog || !takesEffort) return [];
  return catalog.models.find((m) => m.id === model)?.efforts ?? catalog.efforts;
}

/**
 * The effort to start with. An explicit agent gets the remembered one, else
 * its configured default, else the model's own default, else the middle level;
 * null when it offers none. Any other agent: the remembered one, or DEFAULT.
 * @param {boolean} explicit
 * @param {string | undefined} remembered
 * @param {Catalog | undefined} catalog
 * @param {string | null} model
 * @param {string[]} efforts effortsOn()
 * @returns {string | null}
 */
export function chosenEffort(explicit, remembered, catalog, model, efforts) {
  if (!explicit) return remembered ?? DEFAULT;
  if (!efforts.length) return null;
  const own = catalog?.models.find((m) => m.id === model)?.effort;
  return [remembered, catalog?.preferred?.effort, own].find((e) => e && efforts.includes(e))
    ?? efforts[Math.floor((efforts.length - 1) / 2)];
}
