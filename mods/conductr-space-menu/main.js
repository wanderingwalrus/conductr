// @ts-check
// A Space's right-click menu: Rename, the worktree dialogs, Close, and between
// them where the Space sits among the sections of the Spaces list.
// Opened as a popup with props { target: { id }, main? }. `main`: the space
// the section rows move instead, when the one clicked is a worktree drawn
// under its main checkout (it sits in that checkout's section).
// With more than two sections it lists two, and "Move to…" opens the rest
// under it. "Color" opens a row of swatches under it the same way.
// ↑/↓ move, Enter runs, →/← open and shut the row the keyboard is on, ←/→ move
// along the swatches, Esc shuts what is open and then the menu.
// Opened with props { target: { id }, pr: <link>, finished: [<link>] } from a pull request's line
// under the Space, it is that line's menu instead: stop tracking it, or all of
// the Space's.
//
// DERIVED from the `menu` mod shipped with Herdr App 0.1.18
// (https://github.com/herdrdev/herdr-app): its Space items, git checkout
// detection, icons, shortcut hints and keys. Changed by Mark Chaimungkalanont,
// 2026: only the Space menu is kept, and the section rows and the pull request
// line's menu are added. The Color row and its swatches are from the
// `sheet-side` mod's menu, shipped with Herdr App 0.1.20.
// Licensed under the Apache License, Version 2.0: see LICENSE-APACHE and NOTICE
// in the folder that holds mods/.
// What a section is and how it is stored: lib/sections.js; the pull requests a
// Space tracks: lib/pr-list.js; a Space's colors: lib/space-tile.js.

import { View, div, svg } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { run, props, closeOverlay, openOverlay, theme, keys, spaces, panes, exec, shared, setShared, checking, notify, layoutOptions } from "herdr";
import { DISMISSED_KEY, PRS_KEY, parseRef, parseStored, untrack } from "./lib/pr-list.js";
import { COLORS_KEY, PALETTE, stringMap, swatchFill, withColor } from "./lib/space-tile.js";
import { SECTIONS_KEY, assignSpace, choiceLabel, moveChoices, parseSections, storedSections } from "./lib/sections.js";

/** @typedef {import("herdr").SpaceInfo} SpaceInfo */
/** @typedef {import("./lib/sections.js").MoveChoice} MoveChoice */
/** @typedef {Record<string, `#${string}`>} Theme theme() as the color it is */
/** @typedef {"main" | "linked" | null} Checkout a repo's own checkout, a worktree, or not in git */
/**
 * @typedef {object} Item
 * @property {string} label
 * @property {string} icon   a workspace-chrome icon's name
 * @property {string} [hint] the key bound to it
 * @property {boolean} [rule] a line is drawn above it
 * @property {"sections" | "colors"} [opens] it opens and shuts what is under it (the rest of the sections, the colors) and the menu stays open
 * @property {boolean} [inner] it is one of the rows "Move to…" opened: drawn set in
 * @property {() => void} [act] what it does once the menu has closed
 */

const read = () => parseSections(shared(SECTIONS_KEY));

/**
 * The space ids the menu was opened with. props() is whatever the opener sent.
 * `pr`: the pull request whose line was clicked, when it is that line's menu.
 * `finished`: the space's pull requests that are merged or closed, as the opener knows them.
 * @returns {{ id: string | null, main: string | null, pr: string | null, finished: string[], overlay: string }}
 */
function opened() {
  const p = props() ?? {};
  const id = typeof p.target?.id === "string" ? p.target.id : null;
  /** @type {string[]} */
  const finished = [];
  for (const one of /** @type {unknown[]} */ (Array.isArray(p.finished) ? p.finished : [])) {
    const ref = parseRef(one);
    if (ref) finished.push(ref);
  }
  return { id, main: typeof p.main === "string" && p.main !== id ? p.main : null, pr: parseRef(p.pr), finished, overlay: p.overlay };
}

/**
 * Stops tracking pull requests on a space, and says how to get one back.
 * @param {string} space @param {string[]} refs
 */
function stopTracking(space, refs) {
  const before = { prs: parseStored(shared(PRS_KEY)), dismissed: parseStored(shared(DISMISSED_KEY)) };
  const now = untrack(before.prs, before.dismissed, space, refs);
  setShared(PRS_KEY, now.prs);
  setShared(DISMISSED_KEY, now.dismissed);
  notify({
    title: refs.length === 1 ? `Stopped tracking #${numberOf(refs[0])}` : `Stopped tracking ${refs.length} pull requests`,
    body: "Add one back from a terminal in the space: space-pr.sh add <link>",
    timeout: 6000,
  });
}

/** @param {string} ref a pull request's link */
const numberOf = (ref) => /(\d+)$/.exec(ref)?.[1] ?? "";

/**
 * A pull request line's rows.
 * @param {string} space @param {string} ref
 * @param {string[]} finished the ones the opener says are merged or closed
 * @returns {Item[]}
 */
function prItems(space, ref, finished) {
  const all = parseStored(shared(PRS_KEY))[space] ?? [];
  const over = all.filter((x) => finished.includes(x));
  // Not when it would only repeat the row above or below it.
  const offerOver = over.length > 0 && over.length < all.length && !(over.length === 1 && over[0] === ref);
  return [
    { label: `Untrack #${numberOf(ref)}`, icon: "minus", act: () => stopTracking(space, [ref]) },
    ...(offerOver ? [{ label: `Untrack merged / closed (${over.length})`, icon: "check", act: () => stopTracking(space, over) }] : []),
    ...(all.length > 1 ? [{ label: `Untrack all ${all.length}`, icon: "x", act: () => stopTracking(space, all) }] : []),
  ];
}

/**
 * Where a space is now: its first terminal's live folder, else where it was made.
 * @param {SpaceInfo} s
 */
function place(s) {
  const tabs = new Set((s.tabs ?? []).map((c) => c.id));
  return panes().find((p) => tabs.has(p.tab) && p.cwd)?.cwd || s.folder;
}

/**
 * @param {string} folder @param {string | null} on the space's machine
 * @returns {Promise<Checkout>}
 */
async function checkout(folder, on) {
  const top = await exec("git", ["rev-parse", "--show-toplevel"], { cwd: folder, on });
  const common = await exec("git", ["rev-parse", "--path-format=absolute", "--git-common-dir"], { cwd: folder, on });
  if (top.code !== 0 || common.code !== 0) return null;
  return common.stdout.trim() === `${top.stdout.trim()}/.git` ? "main" : "linked";
}

/**
 * The key bound to a command, for the hint on the right.
 * @param {string} command
 */
const shortcut = (command) => keys().find((b) => b.section === "global" && b.action === command)?.keys ?? "";

/**
 * @param {"new" | "open" | "remove"} action @param {string} space
 */
function worktreeDialog(action, space) {
  openOverlay({
    mod: "conductr-worktree", kind: "dialog",
    ...(action === "open" ? { width: 560, height: 480 } : { width: 440, height: 260 }),
    props: { space, action },
  });
}

/**
 * What a section row does to `space`.
 * @param {MoveChoice} choice @param {string} space
 */
function move(choice, space) {
  if (choice.kind === "new") openOverlay({ mod: "conductr-section", kind: "dialog", width: 380, props: { space } });
  else setShared(SECTIONS_KEY, storedSections(assignSpace(read(), space, choice.kind === "move" ? choice.section : null)));
}

/**
 * The menu's rows for the space `id`.
 * @param {string} id @param {string | null} main @param {Checkout} git
 * @param {boolean} rest "Move to…" is open: the rest of the sections are listed under it
 * @returns {Item[]}
 */
function items(id, main, git, rest) {
  const moved = main ?? id;
  const other = main ? spaces().find((s) => s.id === main)?.name ?? null : null;
  const { rows, more } = moveChoices(read(), moved);
  /** @param {MoveChoice} choice @param {boolean} rule @returns {Item} */
  const section = (choice, rule) => ({
    label: choiceLabel(choice, other),
    icon: choice.kind === "new" ? "folder-plus" : choice.kind === "remove" ? "minus" : choice.kind === "move" && choice.here ? "check" : "folder",
    rule,
    ...(choice.kind === "more" ? { opens: /** @type {const} */ ("sections") } : {}),
    // Its own section is listed so the list is whole: choosing it only closes the menu.
    ...(choice.kind === "more" || (choice.kind === "move" && choice.here) ? {} : { act: () => move(choice, moved) }),
  });
  // Under "Move to…" a section's name says enough.
  /** @param {MoveChoice} choice @returns {Item} */
  const inner = (choice) => ({ ...section(choice, false), inner: true, ...(choice.kind === "move" ? { label: choice.name } : {}) });
  /** @param {string} label @param {"new" | "open" | "remove"} action @returns {Item} */
  const worktree = (label, action) => ({ label, icon: "git-branch", act: () => worktreeDialog(action, id) });
  return [
    { label: "Rename", icon: "square-pen", hint: shortcut("space.rename"), act: () => run("space.rename", { id }) },
    ...(git ? [worktree("New worktree", "new"), worktree("Open worktree", "open")] : []),
    ...(git === "linked" ? [worktree("Remove worktree", "remove")] : []),
    ...rows.flatMap((choice, n) => [section(choice, n === 0), ...(choice.kind === "more" && rest ? more.map(inner) : [])]),
    { label: "Color", icon: "circle-check", rule: true, opens: "colors" },
    { label: "Close", icon: "x", hint: shortcut("space.close"), rule: true, act: () => run("space.close", { id }) },
  ];
}

export default class SpaceMenu extends View {
  /** The row the keyboard is on. */
  at = 0;
  /** @type {Checkout} the clicked space's checkout, once git has answered */
  git = null;
  /** "Move to…" is open: the rest of the sections are listed under it. */
  rest = false;
  /** The row of colors under "Color" is open. */
  colors = false;
  /** The swatch the keyboard is on, -1 for none. */
  colorAt = -1;

  /** @param {unknown} _props @param {import("gpui-kit").Context} cx */
  init(_props, cx) {
    this.handle = cx.focus_handle();
    this.handle.focus();
    if (checking()) return;
    const { id, pr } = opened();
    const space = spaces().find((s) => s.id === id);
    const folder = space && place(space);
    // A pull request's menu has no worktree rows to ask git about.
    if (!folder || pr) return;
    cx.spawn(async (cx) => {
      try {
        this.git = await checkout(folder, space.machine);
      } catch {
        // git isn't installed or the folder is gone: the menu goes without its worktree rows.
        this.git = null;
      }
      cx.notify();
    });
  }

  /**
   * @param {Item | undefined} item @param {import("gpui-kit").Context} cx
   */
  choose(item, cx) {
    if (!item) return;
    if (item.opens === "colors") {
      this.colors = !this.colors;
      this.colorAt = -1;
      cx.notify();
      return;
    }
    if (item.opens === "sections") {
      this.rest = !this.rest;
      cx.notify();
      return;
    }
    closeOverlay(opened().overlay);
    item.act?.();
  }

  /**
   * Gives the space the menu is for a color.
   * @param {string} color a PALETTE name
   */
  chooseColor(color) {
    const { id, overlay } = opened();
    if (id && spaces().some((s) => s.id === id)) setShared(COLORS_KEY, withColor(shared(COLORS_KEY), id, color));
    closeOverlay(overlay);
  }

  /**
   * The row of colors under "Color": the space's own is ticked.
   * @param {Theme} t @param {string | null} id
   */
  swatchRow(t, id) {
    const selected = (id && stringMap(shared(COLORS_KEY))[id]) || PALETTE[0][0];
    const tiles = layoutOptions().space_marks !== "dot";
    return h_flex().h(33).px(6).gap(3).items_center().children(PALETTE.map(([color, name], j) =>
      h_flex()
        .id(`swatch-${color}`)
        .size(28)
        .items_center()
        .justify_center()
        .rounded(5)
        .tooltip(name)
        .cursor_pointer()
        .hover((s) => s.bg(t.hover))
        .when(j === this.colorAt, (el) => el.bg(t.selected))
        .on_click(() => this.chooseColor(color))
        .child(h_flex().size(16).items_center().justify_center().rounded(4)
          .bg(/** @type {`#${string}`} */ (swatchFill(color, t, tiles)))
          .when(color === selected, (el) => el.child(svg("mods/workspace-chrome/check.svg").size(11).flex_none().text_color(t.chrome))))));
  }

  render() {
    const t = /** @type {Theme} */ (theme());
    const { id, main, pr, finished, overlay } = opened();
    const list = !id ? [] : pr ? prItems(id, pr, finished) : items(id, main, this.git, this.rest);
    const on = list[this.at];
    return v_flex()
      .id("space-menu")
      .track_focus(this.handle)
      .w_full()
      .min_h(0)
      .overflow_y_scroll()
      .p(5)
      .bg(t.popover)
      .text_size(12.8)
      .on_key_down((e, cx) => {
        const moreAt = list.findIndex((it) => it.opens === "sections");
        if (e.key === "escape") {
          // Esc shuts what is open first, then the menu.
          if (this.colors) { this.colors = false; this.colorAt = -1; }
          else if (this.rest) { this.rest = false; if (on?.inner) this.at = moreAt; }
          else closeOverlay(overlay);
        } else if (!list.length) return;
        else if (e.key === "down" || e.key === "up") {
          this.colorAt = -1;
          this.at = (this.at + (e.key === "down" ? 1 : list.length - 1)) % list.length;
        } else if (e.key === "enter" && this.colors && this.colorAt >= 0) this.chooseColor(PALETTE[this.colorAt][0]);
        else if (e.key === "enter") this.choose(on, cx);
        else if (e.key === "right" && on?.opens === "sections" && !this.rest) this.rest = true;
        else if (e.key === "left" && this.rest && (on?.opens === "sections" || on?.inner)) {
          this.rest = false;
          this.at = moreAt;
        } else if (e.key === "right" && on?.opens === "colors" && !this.colors) this.colors = true;
        else if (this.colors && (e.key === "left" || e.key === "right")) {
          const count = PALETTE.length;
          this.colorAt = this.colorAt < 0 ? (e.key === "right" ? 0 : count - 1) : (this.colorAt + (e.key === "right" ? 1 : count - 1)) % count;
        }
        else return;
        cx.notify();
      })
      .children(list.map((it, i) =>
        v_flex()
          .when(Boolean(it.rule), (el) => el.child(div().mx(7).my(4).h(1).bg(t.border)))
          .child(h_flex()
            .id(`mi-${i}`)
            .h(31)
            .pl(it.inner ? 31 : 8)
            .pr(8)
            .gap(9)
            .rounded(7)
            .items_center()
            .justify_between()
            .text_color(t.foreground)
            .when(i === this.at, (el) => el.bg(t.selected))
            .hover((s) => s.bg(t.hover))
            .on_click((_e, cx) => this.choose(it, cx))
            .child(svg(`mods/workspace-chrome/${it.icon}.svg`).size(14).flex_none().text_color(t.muted))
            .child(div().flex_1().min_w(0).truncate().child(it.label))
            .child(div().flex_none().text_size(11).text_color(t.dim).child(it.hint ?? ""))
            .when(Boolean(it.opens), (el) => el.child(svg(`mods/workspace-chrome/chevron-${(it.opens === "colors" ? this.colors : this.rest) ? "down" : "right"}.svg`).size(11).flex_none().text_color(t.dim))))
          .when(it.opens === "colors" && this.colors, (el) => el.child(this.swatchRow(t, id)))));
  }
}
