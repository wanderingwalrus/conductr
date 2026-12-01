// @ts-check
// A Space's right-click menu: Rename, the worktree dialogs, Close, and between
// them where the Space sits among the sections of the Spaces list.
// Opened as a popup with props { target: { id }, main? }. `main`: the space
// the section rows move instead, when the one clicked is a worktree drawn
// under its main checkout (it sits in that checkout's section).
// With more than two sections it lists two, and "Move to…" turns the menu to
// all of them. ↑/↓ move, Enter runs, →/← turn to that list and back, Esc closes.
// Opened with props { target: { id }, pr: <link> } from a pull request's line
// under the Space, it is that line's menu instead: stop tracking it, or all of
// the Space's.
//
// DERIVED from the `menu` mod shipped with Herdr App 0.1.18
// (https://github.com/herdrdev/herdr-app): its Space items, git checkout
// detection, icons, shortcut hints and keys. Changed by Mark Chaimungkalanont,
// 2026: only the Space menu is kept, and the section rows and the pull request
// line's menu are added.
// Licensed under the Apache License, Version 2.0: see LICENSE-APACHE and NOTICE
// in the folder that holds mods/.
// What a section is and how it is stored: lib/sections.js; the pull requests a
// Space tracks: lib/pr-list.js.

import { View, div, svg } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { run, props, closeOverlay, openOverlay, theme, keys, spaces, panes, exec, shared, setShared, checking, notify } from "herdr";
import { DISMISSED_KEY, PRS_KEY, parseRef, parseStored, untrack } from "./lib/pr-list.js";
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
 * @property {"more" | "back"} [turns] it turns the menu to its other rows and the menu stays open
 * @property {() => void} [act] what it does once the menu has closed
 */

const read = () => parseSections(shared(SECTIONS_KEY));

/**
 * The space ids the menu was opened with. props() is whatever the opener sent.
 * `pr`: the pull request whose line was clicked, when it is that line's menu.
 * @returns {{ id: string | null, main: string | null, pr: string | null, overlay: string }}
 */
function opened() {
  const p = props() ?? {};
  const id = typeof p.target?.id === "string" ? p.target.id : null;
  return { id, main: typeof p.main === "string" && p.main !== id ? p.main : null, pr: parseRef(p.pr), overlay: p.overlay };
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
 * @returns {Item[]}
 */
function prItems(space, ref) {
  const all = parseStored(shared(PRS_KEY))[space] ?? [];
  return [
    { label: `Untrack #${numberOf(ref)}`, icon: "minus", act: () => stopTracking(space, [ref]) },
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
 * @param {boolean} rest the menu is turned to the list of all sections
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
    ...(choice.kind === "more" ? { hint: "›", turns: /** @type {const} */ ("more") } : {}),
    // Its own section is listed so the list is whole: choosing it only closes the menu.
    ...(choice.kind === "more" || (choice.kind === "move" && choice.here) ? {} : { act: () => move(choice, moved) }),
  });
  if (rest && more.length) {
    return [
      { label: choiceLabel({ kind: "more" }, other).replace(/…$/, ""), icon: "chevron-left", turns: "back" },
      // Under that heading a section's name says enough.
      ...more.map((choice, n) => ({
        ...section(choice, n === 0 || choice.kind === "new"),
        ...(choice.kind === "move" ? { label: choice.name } : {}),
      })),
    ];
  }
  /** @param {string} label @param {"new" | "open" | "remove"} action @returns {Item} */
  const worktree = (label, action) => ({ label, icon: "git-branch", act: () => worktreeDialog(action, id) });
  return [
    { label: "Rename", icon: "square-pen", hint: shortcut("space.rename"), act: () => run("space.rename", { id }) },
    ...(git ? [worktree("New worktree", "new"), worktree("Open worktree", "open")] : []),
    ...(git === "linked" ? [worktree("Remove worktree", "remove")] : []),
    ...rows.map((choice, n) => section(choice, n === 0)),
    { label: "Close", icon: "x", hint: shortcut("space.close"), rule: true, act: () => run("space.close", { id }) },
  ];
}

export default class SpaceMenu extends View {
  /** The row the keyboard is on. */
  at = 0;
  /** @type {Checkout} the clicked space's checkout, once git has answered */
  git = null;
  /** Turned to the list of all sections ("Move to…"). */
  rest = false;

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
    if (item.turns) {
      this.rest = item.turns === "more";
      // On the list: the first section, under the row that goes back.
      this.at = this.rest ? 1 : 0;
      cx.notify();
      return;
    }
    closeOverlay(opened().overlay);
    item.act?.();
  }

  render() {
    const t = /** @type {Theme} */ (theme());
    const { id, main, pr, overlay } = opened();
    const list = !id ? [] : pr ? prItems(id, pr) : items(id, main, this.git, this.rest);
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
        if (e.key === "escape") closeOverlay(overlay);
        else if (!list.length) return;
        else if (e.key === "down") this.at = (this.at + 1) % list.length;
        else if (e.key === "up") this.at = (this.at + list.length - 1) % list.length;
        else if (e.key === "enter") this.choose(on, cx);
        else if (e.key === "right" && on?.turns === "more") this.choose(on, cx);
        else if (e.key === "left" && this.rest) this.choose(list.find((it) => it.turns === "back"), cx);
        else return;
        cx.notify();
      })
      .children(list.map((it, i) =>
        v_flex()
          .when(Boolean(it.rule), (el) => el.child(div().mx(7).my(4).h(1).bg(t.border)))
          .child(h_flex()
            .id(`mi-${i}`)
            .h(31)
            .px(8)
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
            .child(div().flex_none().text_size(11).text_color(t.dim).child(it.hint ?? "")))));
  }
}
