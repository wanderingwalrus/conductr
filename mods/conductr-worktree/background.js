// @ts-check
// Removing a worktree can take a while (a big checkout, programs slow to
// stop). Once the dialog has checked it and closed its space, the rest is
// handed to the spaces list, which is always there, and the dialog closes.
// main.js is Herdr's own worktree mod; this file is what was added.

import { run, setShared, shared } from "herdr";
import { REMOVALS_COMMAND, REMOVALS_KEY, parseRemovals } from "./lib/removals.js";

/** This mod's name, as the app log shows it. */
const MOD_DIR = "conductr-worktree";

/** The mod that takes the removals: the spaces list. */
const TAKER = "conductr-side";

/**
 * Leaves a removal for the spaces list. False when it couldn't be left, so
 * the dialog does it itself.
 * @param {import("./lib/removals.js").Removal} job
 */
export function handOff(job) {
  try {
    setShared(REMOVALS_KEY, [...parseRemovals(shared(REMOVALS_KEY)), job]);
    run(`${TAKER}.${REMOVALS_COMMAND}`, {});
    return true;
  } catch (e) {
    console.log(`${MOD_DIR}: couldn't hand the removal on: ${e instanceof Error ? e.message : String(e)}`);
    return false;
  }
}
