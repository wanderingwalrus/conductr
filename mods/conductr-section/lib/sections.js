// GENERATED from shared/sections.js in the repository this mod is developed in. Edit that file, not this copy.
// @ts-check
// Sections of the Spaces list: named groups of spaces, kept in Herdr's shared
// state under SECTIONS_KEY. Pure: every function takes sections and returns
// new ones, so the views only read, change and store.
//
// Stored as { list: [{ id, name } | { id: LOOSE }], of: { spaceId: sectionId },
// folded: [sectionId] }. The LOOSE entry marks where the spaces in no section
// sit among the sections; a list without it puts them last.

export const SECTIONS_KEY = "space.sections";
export const LOOSE = "loose";

/** @typedef {{ id: string, name: string }} Section */
/**
 * @typedef {object} Sections
 * @property {Section[]} list   the named sections, in order
 * @property {string[]} order   section ids and LOOSE, in the order drawn
 * @property {Record<string, string>} of   space id -> section id
 * @property {string[]} folded  ids of the folded sections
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
  return { list, order, of, folded };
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
  if (section && section !== LOOSE) of[space] = section;
  else delete of[space];
  return { ...sec, of };
}

/** @param {Sections} sec @param {string} id @returns {Sections} */
export function toggleFolded(sec, id) {
  return { ...sec, folded: sec.folded.includes(id) ? sec.folded.filter((x) => x !== id) : [...sec.folded, id] };
}
