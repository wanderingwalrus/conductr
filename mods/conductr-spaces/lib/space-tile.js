// GENERATED from shared/space-tile.js in the repository this mod is developed in. Edit that file, not this copy.
// @ts-check
// A space's avatar tile, drawn the same in the spaces list and the agents
// list: its repo's own icon when one was found, else a letter or emoji, on
// the space's color. Pure.
//
// MARK and EMOJI below are taken unchanged from the `spaces` mod shipped with
// Herdr App 0.1.18 (https://github.com/herdrdev/herdr-app), so this file is
// under the Apache License, Version 2.0: see LICENSE-APACHE and NOTICE in the
// folder that holds mods/.

/** Shared state: { folder: image path under the app home, "" for none }. */
export const ICONS_KEY = "space.icons";
/** Shared state: { folder: repo name, "" outside a repo }. */
export const DIRS_KEY = "space.dirs";
/** Shared state, Herdr's own: { space id: color name or #rrggbb }. */
export const COLORS_KEY = "space.colors";

// What a stored color name looks like on an avatar: one strong color per hue,
// light and dark alike (as Herdr's spaces mod draws them).
/** @type {Record<string, string>} */
const MARK = { ansi6: "#22a99a", ansi3: "#e3814f", ansi4: "#5b8def", ansi5: "#8b7cf6", ansi2: "#3fae6a", ansi1: "#d9649a" };

// The whole leading emoji (as Herdr's spaces mod matches it).
const EMOJI = /^(?:[#*0-9]\uFE0F?\u20E3|\p{Regional_Indicator}{2}|(?:\p{Emoji_Presentation}|(?=[\u{1F000}-\u{1FFFF}])\p{Extended_Pictographic}|\p{Extended_Pictographic}(?=\uFE0F)|\p{Emoji_Modifier_Base}(?=\p{Emoji_Modifier}))\uFE0F?[\p{Emoji_Modifier}\u{E0020}-\u{E007F}]*(?:\u200D\p{Extended_Pictographic}\uFE0F?\p{Emoji_Modifier}?)*)(?![\p{Grapheme_Extend}\p{Emoji_Modifier}\u200D])/u;

/** @param {unknown} v @returns {Record<string, string>} */
export function stringMap(v) {
  if (typeof v !== "object" || v === null || Array.isArray(v)) return {};
  return Object.fromEntries(Object.entries(v).filter(([, value]) => typeof value === "string"));
}

/**
 * What the tile shows for a name: its leading emoji, else its first letter.
 * @param {string} name
 */
export function avatarText(name) {
  return EMOJI.exec(name)?.[0] ?? ([...name][0]?.toUpperCase() ?? "?");
}

/**
 * The tile's fill for a stored color.
 * @param {string | undefined} color a theme color name or #rrggbb
 * @param {Record<string, string>} theme
 */
export function tileFill(color = "ansi6", theme) {
  return color.startsWith("#") ? color : (MARK[color] ?? theme[color] ?? MARK.ansi6);
}

/**
 * Where a space is now: its first terminal's live folder, else where it was made.
 * @param {{ folder: string, tabs?: { id: string }[] }} space
 * @param {{ tab: string, cwd: string | null }[]} panes
 */
export function placeOf(space, panes) {
  const tabs = new Set((space.tabs ?? []).map((t) => t.id));
  return panes.find((p) => tabs.has(p.tab) && p.cwd)?.cwd || space.folder;
}

/**
 * What a folder's letter tile is named after: its repo, else the folder ("~" at home).
 * @param {string | null | undefined} folder
 * @param {Record<string, string>} repoNames DIRS_KEY's value
 * @param {string} home
 */
export function dirLabel(folder, repoNames, home) {
  if (!folder) return "";
  return repoNames[folder] || (folder === home ? "~" : folder.replace(/\/+$/, "").split("/").pop() ?? "");
}

/**
 * The open space on this computer that is at `dir` (where it was made, or
 * where it is now), so a folder can wear that space's tile. Null: none is.
 * @template {{ id: string, folder: string, machine?: string | null, tabs?: { id: string }[] }} S
 * @param {string} dir
 * @param {S[]} spaces
 * @param {{ tab: string, cwd: string | null }[]} panes
 * @returns {S | null}
 */
export function spaceAt(dir, spaces, panes) {
  const local = spaces.filter((s) => !s.machine);
  return local.find((s) => s.folder === dir) ?? local.find((s) => placeOf(s, panes) === dir) ?? null;
}
