// @ts-check
// What a space's avatar tile shows in the Spaces list: the repo's own icon when
// conductr-agents found one, else a letter for its directory. lib/space-tile.js has
// the rules both lists share.

import { home, shared } from "herdr";
import { DIRS_KEY, ICONS_KEY, dirLabel, stringMap } from "./lib/space-tile.js";

/**
 * @param {import("herdr").SpaceInfo} space
 * @param {string | null} folder where the space is now
 * @returns {{ pic: string | null, label: string }} `pic`: an image path under
 *   the app home. `label`: what the letter tile is named after.
 */
export function tileOf(space, folder) {
  // Icons are read from this computer's folders only.
  if (space.machine) return { pic: null, label: space.name };
  return {
    pic: stringMap(shared(ICONS_KEY))[folder] || null,
    label: dirLabel(folder, stringMap(shared(DIRS_KEY)), home()) || space.name,
  };
}
