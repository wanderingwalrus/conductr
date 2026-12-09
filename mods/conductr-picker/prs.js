// @ts-check
// Pull requests in the picker: type a number, a word of a title or an author
// and the spaces tracking that pull request show it. Enter goes to the space,
// cmd-enter (or ctrl+o) opens the pull request. main.js is Herdr's own picker;
// this file is what was added.

import { div } from "gpui-kit";
import { h_flex } from "gpui-base";
import { exec, notify, shared } from "herdr";
import { PRS_KEY, parseStored } from "./lib/pr-list.js";
import { PR_FOUND_KEY, matchPrs, parseFound } from "./lib/pr-search.js";

/** @typedef {import("./lib/pr-search.js").Found} Found */
/** @typedef {Record<string, `#${string}`>} Theme theme() as the color it is */

/** This mod's name, as the app log shows it. */
const MOD_DIR = "conductr-picker";

/**
 * Finds each space's pull requests that match what was typed.
 * @param {string} typed
 * @returns {(space: string) => Found[]}
 */
export function prFinder(typed) {
  if (!typed.trim()) return () => [];
  const tracked = parseStored(shared(PRS_KEY));
  const found = parseFound(shared(PR_FOUND_KEY));
  return (space) => matchPrs(found, tracked[space] ?? [], typed);
}

/**
 * Opens a pull request in the browser: macOS's `open`, else `xdg-open`.
 * @param {string} url
 */
export async function openPr(url) {
  for (const opener of ["open", "xdg-open"]) {
    try {
      if ((await exec(opener, [url])).code === 0) return;
    } catch {
      // Not on this computer: the next one may be.
    }
  }
  console.log(`${MOD_DIR}: neither open nor xdg-open could open ${url}`);
  notify({ title: "Couldn't open the pull request", body: url, level: "error" });
}

/**
 * A pull request's row: number (bright when yours), state, title, and when
 * it is the chosen row how to open it.
 * @param {Theme} t @param {{ pr: Found, n: number }} r @param {boolean} on it is the chosen row
 * @param {() => void} go
 */
export function prRow(t, { pr, n }, on, go) {
  const state = { open: t.ansi2, draft: t.dim, merged: t.accent, closed: t.ansi1 }[pr.state];
  return h_flex().id(`pk-pr-${n}`).mx(4).px(10).h(32).rounded(7).gap(8).items_center().cursor_pointer()
    .when(on, (el) => el.bg(t.hover))
    .hover((s) => s.bg(t.hover))
    .on_click(go)
    .child(div().w(12).flex_none())
    .child(div().flex_none().font_semibold().text_color(pr.mine === false ? t.dim : t.foreground).child(`#${pr.number}`))
    .when(pr.mine === false && Boolean(pr.author), (el) => el.child(div().flex_none().text_size(11).text_color(t.dim).child(`@${pr.author}`)))
    .child(div().flex_none().text_size(11).text_color(state).child(pr.state))
    .child(div().flex_1().min_w(0).truncate().text_color(t.muted).child(pr.title))
    .when(on, (el) => el.child(div().flex_none().text_size(11).text_color(t.dim).child("↵ space · ⌘↵ open")));
}
