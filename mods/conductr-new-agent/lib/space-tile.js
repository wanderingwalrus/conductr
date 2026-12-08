// GENERATED from shared/space-tile.js in the repository this mod is developed in. Edit that file, not this copy.
// @ts-check
// A space's avatar tile, drawn the same in the spaces list and the agents
// list: its repo's own icon when one was found, else a letter or emoji, on
// the space's color. Pure.
//
// MARK, EMOJI and PALETTE below are taken unchanged from the `sheet-side` mod shipped with
// Herdr App 0.1.20 (https://github.com/herdrdev/herdr-app), so this file is
// under the Apache License, Version 2.0: see LICENSE-APACHE and NOTICE in the
// folder that holds mods/.

/** Shared state: { folder: image path under the app home, "" for none }. */
export const ICONS_KEY = "space.icons";
/** Shared state: { folder: repo name, "" outside a repo }. */
export const DIRS_KEY = "space.dirs";
/** Shared state, Herdr's own: { space id: color name or #rrggbb }. */
export const COLORS_KEY = "space.colors";

// What a stored color name looks like on an avatar: one strong color per hue,
// light and dark alike (as Herdr's spaces list draws them).
/** @type {Record<string, string>} */
const MARK = { ansi6: "#1b8a7e", ansi3: "#c8653a", ansi4: "#3f74d9", ansi5: "#7461e0", ansi2: "#2f8f55", ansi1: "#c24f84" };

// The whole leading emoji (as Herdr's spaces list matches it).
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

/** The colors a space can be given, in the order its menu offers them: [stored name, what to call it]. */
export const PALETTE = /** @type {const} */ ([
  ["ansi6", "Cyan"], ["ansi3", "Yellow"], ["ansi4", "Blue"],
  ["ansi5", "Magenta"], ["ansi2", "Green"], ["ansi1", "Red"],
]);

/**
 * A color's swatch in the space menu: what the space will show once chosen.
 * Tiles wear the strong colors, dots the theme's own.
 * @param {string} color a PALETTE name
 * @param {Record<string, string>} theme
 * @param {boolean} tiles spaces are marked with tiles, not color dots
 */
export function swatchFill(color, theme, tiles) {
  return tiles ? tileFill(color, theme) : (theme[color] ?? tileFill(color, theme));
}

/**
 * The stored colors with `space` given `color`. Whatever was stored that isn't
 * a map of colors is dropped.
 * @param {unknown} stored COLORS_KEY's value
 * @param {string} space @param {string} color
 * @returns {Record<string, string>}
 */
export function withColor(stored, space, color) {
  return { ...stringMap(stored), [space]: color };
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
