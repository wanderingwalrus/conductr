// GENERATED from shared/sections.js in the repository this mod is developed in. Edit that file, not this copy.
// @ts-check
// Sections of the Spaces list: named groups of spaces, kept in Herdr's shared
// state under SECTIONS_KEY. Pure: every function takes sections and returns
// new ones, so the views only read, change and store.
//
// Stored as { list: [{ id, name } | { id: LOOSE }], of: { spaceId: sectionId },
// folded: [sectionId], recent?: [sectionId], sort?: { sectionId: "agent", LOOSE: "manual" } }
// (once `last?: sectionId` in place of `recent`). The LOOSE entry marks where the spaces in no section
// sit among the sections; a list without it puts them last.

export const SECTIONS_KEY = "space.sections";
export const LOOSE = "loose";
/** What the header over the spaces in no section says. */
export const LOOSE_NAME = "Spaces";
/**
 * The order a section's spaces are drawn in: as dragged, or by what their
 * agents last did (the ones that need you, then the latest change first).
 * @typedef {"manual" | "agent"} Sort
 */

/** The most sections a space's menu lists itself; with more in all it adds "Move to…". */
export const MOVES_LISTED = 2;

/**
 * `recent` with `id` now the newest.
 * @param {string[]} recent @param {string} id
 */
const usedLast = (recent, id) => [id, ...recent.filter((x) => x !== id)].slice(0, MOVES_LISTED);

/** @typedef {{ id: string, name: string }} Section */
/**
 * @typedef {object} Sections
 * @property {Section[]} list   the named sections, in order
 * @property {string[]} order   section ids and LOOSE, in the order drawn
 * @property {Record<string, string>} of   space id -> section id
 * @property {string[]} folded  ids of the folded sections
 * @property {string[]} recent  the sections spaces were last put in, newest first: at most MOVES_LISTED, all existing
 * @property {Record<string, Sort>} sort  the sections (LOOSE too) not ordered as they are by default (`defaultSort`)
 */

/** @param {unknown} v @returns {v is Record<string, unknown>} */
const isRecord = (v) => typeof v === "object" && v !== null && !Array.isArray(v);

/**
 * Sections from whatever is stored. Anything malformed is dropped rather than
 * thrown on: shared state is a file other mods and people can edit.
 * @param {unknown} raw
 * @returns {Sections}
 */
export function parseSections(raw) {
  const stored = isRecord(raw) ? raw : {};
  /** @type {Section[]} */
  const list = [];
  /** @type {string[]} */
  const order = [];
  for (const entry of Array.isArray(stored.list) ? stored.list : []) {
    if (!isRecord(entry) || typeof entry.id !== "string" || !entry.id || order.includes(entry.id)) continue;
    order.push(entry.id);
    if (entry.id !== LOOSE) list.push({ id: entry.id, name: typeof entry.name === "string" ? entry.name : entry.id });
  }
  if (!order.includes(LOOSE)) order.push(LOOSE);
  /** @type {Record<string, string>} */
  const of = {};
  for (const [space, section] of Object.entries(isRecord(stored.of) ? stored.of : {})) {
    if (typeof section === "string") of[space] = section;
  }
  const folded = (Array.isArray(stored.folded) ? stored.folded : []).filter((id) => typeof id === "string");
  const used = Array.isArray(stored.recent) ? stored.recent : [stored.last];
  const recent = [...new Set(list.map((s) => s.id).filter((id) => used.includes(id)).sort((x, y) => used.indexOf(x) - used.indexOf(y)))].slice(0, MOVES_LISTED);
  /** @type {Record<string, Sort>} */
  const sort = {};
  for (const [id, how] of Object.entries(isRecord(stored.sort) ? stored.sort : {})) {
    if ((how === "agent" || how === "manual") && how !== defaultSort(id) && order.includes(id)) sort[id] = how;
  }
  return { list, order, of, folded, recent, sort };
}

/**
 * The order of a section nobody has chosen one for: the spaces in no section
 * follow their agents, a named section stays as dragged.
 * @param {string} id a section's, or LOOSE
 * @returns {Sort}
 */
export function defaultSort(id) {
  return id === LOOSE ? "agent" : "manual";
}

/**
 * How a section's spaces are ordered.
 * @param {Sections} sec @param {string} id a section's, or LOOSE
 * @returns {Sort}
 */
export function sortOf(sec, id) {
  return sec.sort[id] ?? defaultSort(id);
}

/**
 * @param {Sections} sec @param {string} id a section's, or LOOSE @param {Sort} sort
 * @returns {Sections}
 */
export function setSort(sec, id, sort) {
  const rest = Object.fromEntries(Object.entries(sec.sort).filter(([x]) => x !== id));
  return { ...sec, sort: sort !== defaultSort(id) && sec.order.includes(id) ? { ...rest, [id]: sort } : rest };
}

/**
 * The shape to store.
 * @param {Sections} sec
 */
export function storedSections(sec) {
  return {
    list: sec.order.flatMap((id) => (id === LOOSE ? [{ id }] : sec.list.filter((s) => s.id === id))),
    of: sec.of,
    folded: sec.folded,
    ...(sec.recent.length ? { recent: sec.recent } : {}),
    ...(Object.keys(sec.sort).length ? { sort: sec.sort } : {}),
  };
}

/** @param {Sections} sec @param {string[]} order @returns {Sections} */
function reordered(sec, order) {
  const list = order.flatMap((id) => sec.list.filter((s) => s.id === id));
  return { ...sec, list, order };
}

/**
 * The section a space is in, or null: none, or one that no longer exists.
 * @param {Sections} sec @param {string} space @returns {string | null}
 */
export function sectionOf(sec, space) {
  const id = sec.of[space];
  return id !== undefined && sec.list.some((s) => s.id === id) ? id : null;
}

/**
 * A new section, just above the loose spaces or at the very end.
 * @param {Sections} sec
 * @param {Section} section
 * @param {{ below?: boolean, space?: string | null }} [options] `space` goes into it
 * @returns {Sections}
 */
export function addSection(sec, section, { below = false, space = null } = {}) {
  if (section.id === LOOSE || sec.order.includes(section.id)) return sec;
  const order = [...sec.order];
  order.splice(below ? order.length : order.indexOf(LOOSE), 0, section.id);
  return {
    ...reordered({ ...sec, list: [...sec.list, section] }, order),
    of: space ? { ...sec.of, [space]: section.id } : sec.of,
    recent: space ? usedLast(sec.recent, section.id) : sec.recent,
  };
}

/** @param {Sections} sec @param {string} id @param {string} name @returns {Sections} */
export function renameSection(sec, id, name) {
  return { ...sec, list: sec.list.map((s) => (s.id === id ? { ...s, name } : s)) };
}

/**
 * Without the section; its spaces go back to none.
 * @param {Sections} sec @param {string} id @returns {Sections}
 */
export function removeSection(sec, id) {
  if (id === LOOSE) return sec;
  return {
    list: sec.list.filter((s) => s.id !== id),
    order: sec.order.filter((x) => x !== id),
    of: Object.fromEntries(Object.entries(sec.of).filter(([, section]) => section !== id)),
    folded: sec.folded.filter((x) => x !== id),
    recent: sec.recent.filter((x) => x !== id),
    sort: Object.fromEntries(Object.entries(sec.sort).filter(([x]) => x !== id)),
  };
}

/**
 * `id` takes `onto`'s place and the ones between shift by one; `onto` null:
 * to the very top, above any loose spaces.
 * @param {Sections} sec @param {string} id @param {string | null} onto @returns {Sections}
 */
export function moveSection(sec, id, onto) {
  const from = sec.order.indexOf(id);
  const to = onto === null ? 0 : sec.order.indexOf(onto);
  if (id === LOOSE || from === -1 || to === -1 || from === to) return sec;
  const order = [...sec.order];
  order.splice(to, 0, order.splice(from, 1)[0]);
  return reordered(sec, order);
}

/**
 * `id` to just below the loose spaces.
 * @param {Sections} sec @param {string} id @returns {Sections}
 */
export function moveBelowLoose(sec, id) {
  if (id === LOOSE || !sec.order.includes(id)) return sec;
  const order = sec.order.filter((x) => x !== id);
  order.splice(order.indexOf(LOOSE) + 1, 0, id);
  return reordered(sec, order);
}

/**
 * `space` into `section`, or out of any (null).
 * @param {Sections} sec @param {string} space @param {string | null} section @returns {Sections}
 */
export function assignSpace(sec, space, section) {
  const of = { ...sec.of };
  const into = section && section !== LOOSE;
  if (into) of[space] = section;
  else delete of[space];
  return { ...sec, of, recent: into && sec.list.some((s) => s.id === section) ? usedLast(sec.recent, section) : sec.recent };
}

/** @param {Sections} sec @param {string} id @returns {Sections} */
export function toggleFolded(sec, id) {
  return { ...sec, folded: sec.folded.includes(id) ? sec.folded.filter((x) => x !== id) : [...sec.folded, id] };
}

/**
 * A row of a space's menu: into a section (`here`: the one it is already in),
 * out of the one it is in, into a new one, or on to the list of all sections.
 * @typedef {{ kind: "move", section: string, name: string, here?: true } | { kind: "remove" } | { kind: "new" } | { kind: "more" }} MoveChoice
 */

/**
 * Where a space can go from its menu. `rows`: every section but its own, in
 * the order drawn, out of its section when it is in one, and a new section.
 * With more than MOVES_LISTED sections in all (above and below the loose
 * spaces alike), `rows` has MOVES_LISTED of them, the ones spaces were last
 * put in first and then the first drawn, and "more" in place of the new
 * section. It opens `more`: the sections not in `rows`, its own marked, then
 * a new one.
 * @param {Sections} sec
 * @param {unknown} space its id; anything else is a space in no section
 * @returns {{ rows: MoveChoice[], more: MoveChoice[] }}
 */
export function moveChoices(sec, space) {
  const current = typeof space === "string" ? sectionOf(sec, space) : null;
  /** @type {MoveChoice[]} */
  const all = sec.list.map((s) => ({ kind: "move", section: s.id, name: s.name, ...(s.id === current ? { here: /** @type {const} */ (true) } : {}) }));
  const others = all.filter((m) => m.kind === "move" && !m.here);
  /** @type {MoveChoice[]} */
  const remove = current ? [{ kind: "remove" }] : [];
  if (all.length <= MOVES_LISTED) return { rows: [...others, ...remove, { kind: "new" }], more: [] };
  const at = (/** @type {MoveChoice} */ m) => (m.kind === "move" ? sec.recent.indexOf(m.section) : -1);
  // Stable: the ones never used keep the order drawn, after the ones that were.
  const shown = [...others].sort((a, b) => (at(a) === -1 ? MOVES_LISTED : at(a)) - (at(b) === -1 ? MOVES_LISTED : at(b))).slice(0, MOVES_LISTED);
  return { rows: [...shown, { kind: "more" }, ...remove], more: [...all.filter((m) => !shown.includes(m)), { kind: "new" }] };
}

/** A space's name in a menu row is cut to this, so the section after it still shows. */
const NAME_MOST = 16;

/**
 * What a menu row says. `other`: the name of the space it moves when that is
 * not the one the menu is for (a worktree's row moves its main checkout).
 * @param {MoveChoice} choice @param {string | null} [other]
 */
export function choiceLabel(choice, other = null) {
  if (other && other.length > NAME_MOST) other = `${other.slice(0, NAME_MOST - 1).trimEnd()}…`;
  const who = other ? `"${other}" ` : "";
  if (choice.kind === "move") return `Move ${who}to ${choice.name}`;
  if (choice.kind === "more") return `Move ${who}to…`;
  if (choice.kind === "remove") return `Remove ${who}from section`;
  return other ? `New section with "${other}"…` : "New section…";
}
