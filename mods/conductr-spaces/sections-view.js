// @ts-check
// Sections in the Spaces list: a header per section, the line over the spaces
// in none, and dragging spaces and headers between them. main.js is Herdr's own
// spaces mod; this file is what was added, installed onto its view.
// What a section is and how it is stored: lib/sections.js.

import { div, svg } from "gpui-kit";
import { h_flex } from "gpui-base";
import { openOverlay, setShared, shared, spaces } from "herdr";
import {
  LOOSE, SECTIONS_KEY, assignSpace, moveBelowLoose, moveSection, parseSections, sectionOf,
  storedSections, toggleFolded,
} from "./lib/sections.js";

/** @typedef {import("./lib/sections.js").Sections} Sections */
/** @typedef {import("./lib/sections.js").Section} Section */
/** @typedef {Record<string, `#${string}`>} Theme */
/** @typedef {import("gpui-kit").Context} Context */
/** @typedef {import("gpui-kit").Element} Element */
/** @typedef {{ w: import("herdr").SpaceInfo, tree: string | null, sec?: string | null }} Row */
/** Drop target: the "Spaces" title. */
const TOP = "top";
/** The rail's cell width, as in main.js. */
const RAIL_CELL = 32;

const read = () => parseSections(shared(SECTIONS_KEY));
/** @param {Sections} sec */
const store = (sec) => setShared(SECTIONS_KEY, storedSections(sec));

/** @param {Element} el */
const railCell = (el) => h_flex().flex_none().justify_center().child(el);

/**
 * The methods main.js gains. Never constructed: installSections copies them
 * onto the Spaces view, whose `pressed` and `over` are Herdr's own drag state.
 */
class SectionMethods {
  /** @type {string | null} the space being dragged (Herdr's own) */
  pressed;
  /** @type {string | null} the space it is over (Herdr's own) */
  over;
  /** @type {string | null | undefined} the header it is over: a section id, LOOSE or TOP */
  overSection;
  /** @type {string | null | undefined} the section whose header is being dragged */
  movingSection;
  /** @type {Record<string, string> | undefined} worktree space id -> the main checkout's space it is drawn under */
  mainOf;

  /**
   * Tags each row with its section and puts the rows in section order,
   * keeping the order within each. A worktree goes with its main checkout.
   * @param {Row[]} rows
   */
  bySection(rows) {
    const sec = read();
    const rank = Object.fromEntries(sec.order.map((id, n) => [id, n]));
    /** @type {string | null} */
    let parent = null;
    /** @type {string | null} */
    let main = null;
    this.mainOf = {};
    for (const r of rows) {
      if (!r.tree) {
        parent = sectionOf(sec, r.w.id);
        main = r.w.id;
      } else if (main) this.mainOf[r.w.id] = main;
      r.sec = parent;
    }
    rows.sort((a, b) => rank[a.sec ?? LOOSE] - rank[b.sec ?? LOOSE]);
  }

  /**
   * `rows` (already in section order) with a header before each section's.
   * Empty sections show only where `empties` (this computer), so there is
   * somewhere to drag a space into.
   * @param {Row[]} rows
   * @param {(row: Row) => Element} draw
   * @param {Theme} t
   * @param {boolean} collapsed the sidebar is a narrow rail
   * @param {string} key the machine, to keep element ids apart
   * @param {boolean} empties
   * @returns {{ items: Element[], active: number }} `active`: the active row's index, or -1
   */
  sectioned(rows, draw, t, collapsed, key, empties) {
    const sec = read();
    /** @type {Element[]} */
    const items = [];
    let active = -1;
    for (const id of sec.order) {
      const loose = id === LOOSE;
      const mine = rows.filter((r) => (r.sec ?? LOOSE) === id);
      if (loose) {
        // A bar keeps them from reading as the section above's; at the top there is none.
        if (items.length && mine.length) items.push(this.looseBar(sec, t, collapsed, key));
      } else {
        if (!mine.length && !empties) continue;
        const folded = sec.folded.includes(id);
        items.push(this.sectionHead(sec, sec.list.find((s) => s.id === id), mine.length, folded, t, collapsed, key));
        if (folded) continue;
      }
      for (const r of mine) {
        if (r.w.active) active = items.length;
        items.push(draw(r));
      }
    }
    return { items, active };
  }

  /** A space or a section header is being dragged. */
  dragging() {
    return this.pressed !== null || Boolean(this.movingSection);
  }

  /**
   * The pointer moved over a drop target while dragging.
   * @param {string} target @param {Context} cx
   */
  dragOver(target, cx) {
    if (!this.dragging() || this.overSection === target) return;
    this.overSection = target;
    this.over = null;
    cx.notify();
  }

  /** */
  endDrag() {
    this.pressed = null;
    this.over = null;
    this.overSection = null;
    this.movingSection = null;
  }

  /**
   * A section's header. Click: fold or unfold. Right-click: rename or delete.
   * Drop a space on it: into the section. Drag it onto another header: the
   * sections reorder.
   * @param {Sections} sec @param {Section} s @param {number} count @param {boolean} folded
   * @param {Theme} t @param {boolean} collapsed @param {string} key
   */
  sectionHead(sec, s, count, folded, t, collapsed, key) {
    const over = this.overSection === s.id;
    const target = this.pressed !== null && over;
    const from = this.movingSection ? sec.order.indexOf(this.movingSection) : -1;
    const here = sec.order.indexOf(s.id);
    const line = from !== -1 && from !== here && over;
    const id = `section-${key}-${s.id}`;
    /** @param {unknown} _e @param {Context} cx */
    const toggle = (_e, cx) => {
      store(toggleFolded(read(), s.id));
      cx.notify();
    };
    /** @param {unknown} _e @param {Context} cx */
    const move = (_e, cx) => this.dragOver(s.id, cx);
    /** @param {unknown} _e @param {Context} cx */
    const up = (_e, cx) => {
      if (target) store(assignSpace(read(), this.pressed, s.id));
      if (line) store(moveSection(read(), this.movingSection, s.id));
      this.endDrag();
      cx.notify();
    };
    if (collapsed) {
      return railCell(div().id(id).w(RAIL_CELL).h(12).flex_none().flex().items_center().px(6).tooltip(s.name)
        .on_mouse_move(move).on_mouse_up("left", up).on_click(toggle)
        .child(div().w_full().h(1).bg(target ? t.accent : t.input)));
    }
    return h_flex().id(id).relative().h(26).mt(6).flex_none().px(8).gap(6).items_center().rounded(6)
      .text_size(11).text_color(t.dim).cursor_pointer().hover((st) => st.bg(t.hover).text_color(t.foreground))
      .when(target, (el) => el.bg(t.selected).text_color(t.foreground))
      .when(this.movingSection === s.id && this.overSection && !over, (el) => el.opacity(0.5))
      // Where it lands: below the header when dragged down, above when dragged up.
      .when(line, (el) => el.child(div().absolute().left(0).right(0).h(2).bg(t.accent)
        .when(from < here, (l) => l.bottom(0)).when(from > here, (l) => l.top(0))))
      .on_mouse_down("left", () => { this.movingSection = s.id; this.overSection = s.id; })
      .on_mouse_move(move).on_mouse_up("left", up).on_click(toggle)
      .on_mouse_down("right", () => this.editSection(s.id))
      .child(svg(`mods/workspace-chrome/chevron-${folded ? "right" : "down"}.svg`).size(11).flex_none())
      .child(div().flex_1().truncate().font_medium().child(s.name))
      .child(div().flex_none().child(count ? String(count) : "empty"));
  }

  /**
   * The line over the spaces in no section, when a section is above them.
   * Drop a section header on it: that section goes just below the line.
   * Drop a space on it: out of its section.
   * @param {Sections} sec @param {Theme} t @param {boolean} collapsed @param {string} key
   */
  looseBar(sec, t, collapsed, key) {
    const over = this.overSection === LOOSE;
    const target = this.pressed !== null && over;
    const line = Boolean(this.movingSection) && sec.order.includes(this.movingSection) && over;
    const lit = target || line;
    const rule = div().w_full().h(lit ? 2 : 1).bg(lit ? t.accent : t.input);
    const el = div().id(`section-${key}-${LOOSE}`).h(12).flex_none().flex().items_center()
      .on_mouse_move((_e, cx) => this.dragOver(LOOSE, cx))
      .on_mouse_up("left", (_e, cx) => {
        if (target) store(assignSpace(read(), this.pressed, null));
        if (line) store(moveBelowLoose(read(), this.movingSection));
        this.endDrag();
        cx.notify();
      });
    if (collapsed) return railCell(el.w(RAIL_CELL).px(6).child(rule));
    return el.mt(6).px(8).child(rule);
  }

  /**
   * A space was dropped on a row: it joins that row's section.
   * @param {string} space @param {string | null | undefined} section
   */
  joinSection(space, section) {
    const sec = read();
    if (sectionOf(sec, space) !== (section ?? null)) store(assignSpace(sec, space, section ?? null));
  }

  /**
   * The "Spaces" title as a drop target: a space dropped on it leaves its
   * section, a section header dropped on it goes to the very top.
   * @template {Element} T
   * @param {T} el the title row
   * @param {Theme} t
   * @returns {T}
   */
  titleDrop(el, t) {
    const over = this.overSection === TOP;
    return el.id("spaces-title")
      .when(this.dragging() && over, (x) => x.bg(t.selected).text_color(t.foreground))
      .on_mouse_move((_e, cx) => this.dragOver(TOP, cx))
      .on_mouse_up("left", (_e, cx) => {
        if (over && this.pressed !== null) store(assignSpace(read(), this.pressed, null));
        if (over && this.movingSection) store(moveSection(read(), this.movingSection, null));
        this.endDrag();
        cx.notify();
      });
  }

  /** The title's text: what a drop on it would do, while dragging over it. */
  titleText() {
    if (this.overSection !== TOP) return "Spaces";
    if (this.pressed !== null) return "Out of its section";
    return this.movingSection ? "To the top" : "Spaces";
  }

  /** @param {Theme} t */
  newSectionButton(t) {
    return div().id("section-new").size(26).flex_none().flex().items_center().justify_center().rounded(6)
      .tooltip("New section, with this space in it")
      .hover((s) => s.bg(t.hover).text_color(t.foreground))
      .on_click(() => this.editSection(null))
      .child(svg("mods/workspace-chrome/folder-plus.svg").size(14));
  }

  /**
   * A space's right-click menu. A worktree drawn under its main checkout sits
   * in that checkout's section, so the menu's section rows move the checkout.
   * @param {import("herdr").SpaceInfo} w
   */
  spaceMenu(w) {
    const main = this.mainOf?.[w.id] ?? null;
    // A popup is as tall as its items; height is only the most. Wider when its rows name the checkout.
    openOverlay({
      mod: "conductr-space-menu", kind: "popup", width: main ? 320 : 240, height: 420,
      props: { target: { id: w.id }, main },
    });
  }

  /**
   * Opens the section dialog: for `section`, or for a new one holding the current space.
   * @param {string | null} section
   */
  editSection(section) {
    openOverlay({
      mod: "conductr-section", kind: "dialog", width: 380,
      ...(section ? { height: 220, props: { section } } : { props: { space: spaces().find((s) => s.active)?.id } }),
    });
  }
}

/**
 * Adds the section methods to the Spaces view.
 * @param {{ prototype: object }} view
 */
export function installSections(view) {
  for (const name of Object.getOwnPropertyNames(SectionMethods.prototype)) {
    if (name !== "constructor") Object.defineProperty(view.prototype, name, Object.getOwnPropertyDescriptor(SectionMethods.prototype, name));
  }
}
