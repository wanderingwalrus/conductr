// @ts-check
// Space tiles in the agents list: where a row names its space, it shows the
// space's avatar tile instead (the repo's own icon when it has one), as the
// spaces list draws it. agents.js is Herdr's own agents list; this file is what
// was added.
//
// The icons are found by space-icon.sh and shared as ICONS_KEY and DIRS_KEY,
// so the spaces list (tile.js) draws the same tiles.

import { image } from "gpui-kit";
import { h_flex } from "gpui-base";
import { appHome, exec, home, setShared, shared } from "herdr";
import { COLORS_KEY, DIRS_KEY, ICONS_KEY, avatarText, dirLabel, placeOf, stringMap, tileFill } from "./lib/space-tile.js";

/** This mod's folder under the app home: where the script and its icon cache are. */
const MOD_DIR = "mods/conductr-side";
const CACHE_DIR = `${MOD_DIR}/space-icons`;
const SCRIPT_TIMEOUT_MS = 15_000;

/** @typedef {Record<string, `#${string}`>} Theme */

/**
 * One folder's icon and repo name, from space-icon.sh. It prints two lines:
 * the icon's path under the app home (empty: none), then the repo's name
 * (empty: not in a repo). A failed run reads as neither.
 * @param {string} folder
 * @returns {Promise<{ icon: string, repo: string }>}
 */
async function lookUp(folder) {
  try {
    const r = await exec("/bin/sh", [`${appHome()}/${MOD_DIR}/space-icon.sh`, folder, appHome(), CACHE_DIR], { timeout: SCRIPT_TIMEOUT_MS });
    if (r.code !== 0) return { icon: "", repo: "" };
    const [icon = "", repo = ""] = r.stdout.split("\n").map((line) => line.trim());
    // Only a file the script put in its own cache is drawn.
    return { icon: icon.startsWith(`${CACHE_DIR}/`) ? icon : "", repo };
  } catch (e) {
    console.log(`${MOD_DIR}: space-icon.sh failed for ${folder}: ${e instanceof Error ? e.message : e}`);
    return { icon: "", repo: "" };
  }
}

/** Finds each space's icon once per folder per start, and draws the tiles. */
export class SpaceTiles {
  /** Folders whose icon was looked for since the app started. */
  asked = new Set();

  /**
   * Looks up the folders not asked about yet and shares what was found. The
   * first answer also drops the folders no longer shown.
   * @param {import("gpui-kit").Context} cx
   * @param {string[]} folders
   */
  find(cx, folders) {
    const fresh = [...new Set(folders)].filter((f) => f && !this.asked.has(f));
    if (!fresh.length) return;
    const first = this.asked.size === 0;
    for (const f of fresh) this.asked.add(f);
    cx.spawn(async (cx) => {
      /** @type {Record<string, string>} */
      const icons = {};
      /** @type {Record<string, string>} */
      const repos = {};
      for (const f of fresh) ({ icon: icons[f], repo: repos[f] } = await lookUp(f));
      for (const [key, found] of /** @type {const} */ ([[ICONS_KEY, icons], [DIRS_KEY, repos]])) {
        const old = stringMap(shared(key));
        const kept = first ? Object.fromEntries(Object.entries(old).filter(([folder]) => this.asked.has(folder))) : old;
        const next = { ...kept, ...found };
        if (JSON.stringify(next) !== JSON.stringify(old)) setShared(key, next);
      }
      cx.notify();
    });
  }

  /**
   * A function drawing an agent's space as its tile; hover says the space's name.
   * @param {import("gpui-kit").Context} cx
   * @param {import("herdr").SpaceInfo[]} spaces
   * @param {import("herdr").PaneInfo[]} panes
   * @param {Theme} t
   */
  drawer(cx, spaces, panes, t) {
    // This computer's spaces only: the icon is read from a local folder.
    const places = new Map(spaces.filter((s) => !s.machine).map((s) => [s.id, placeOf(s, panes)]));
    this.find(cx, [...places.values()]);
    const icons = stringMap(shared(ICONS_KEY));
    const repos = stringMap(shared(DIRS_KEY));
    const colors = stringMap(shared(COLORS_KEY));
    /** @param {import("herdr").AgentInfo} a */
    return (a) => {
      const folder = places.get(a.space);
      const tile = h_flex().id(`ag-space-${a.address}`).size(18).flex_none().rounded(5)
        .bg(/** @type {`#${string}`} */ (tileFill(colors[a.space], t)))
        .items_center().justify_center().tooltip(a.space_name || "");
      // The repo's own icon inside a frame of the space's color, so spaces of one repo still differ.
      if (icons[folder]) return tile.child(image(icons[folder]).w(14).h(14).flex_none().rounded(3));
      return tile.text_size(10.5).font_bold().text_color("#ffffff")
        .child(avatarText(folder ? dirLabel(folder, repos, home()) : a.space_name || ""));
    };
  }
}
