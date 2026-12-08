// @ts-check
// Sections in the Spaces list: a header per section, one over the spaces in
// none, dragging spaces and headers between them, and a section's spaces
// sorted by what their agents last did (activity-model.js), sliding to their
// new places. spaces.js is Herdr's own
// spaces list; this file is what was added, installed onto it.
// What a section is and how it is stored: lib/sections.js.

import { div, svg } from "gpui-kit";
import { h_flex } from "gpui-base";
import { agents, openOverlay, setShared, shared, spaces } from "herdr";
import { activityBySpace, byActivity, heldOrder } from "./activity-model.js";
import {
  LOOSE, LOOSE_NAME, SECTIONS_KEY, assignSpace, moveBelowLoose, moveSection, parseSections, sectionOf,
  sortOf, storedSections, toggleFolded,
} from "./lib/sections.js";

/** @typedef {import("./lib/sections.js").Sections} Sections */
/** @typedef {import("./lib/sections.js").Section} Section */
/** @typedef {Record<string, `#${string}`>} Theme */
/** @typedef {import("gpui-kit").Context} Context */
/** @typedef {import("gpui-kit").Element} Element */
/** @typedef {{ w: import("herdr").SpaceInfo, tree: string | null, sec?: string | null }} Row */
/** Drop target: the "Spaces" title. */
const TOP = "top";
/** The rail's cell width, as in spaces.js. */
const RAIL_CELL = 32;
/** A space's row height, and a worktree's under its checkout, as in spaces.js. */
const ROW = 30;
const TREE_ROW = 28;
/** How long a row takes to slide to its new place in a sorted section. */
const SLIDE = 280;
/** How long after the pointer leaves the list its sorted rows stay put: long enough to come back. */
const HOLD = 700;

const read = () => parseSections(shared(SECTIONS_KEY));
/** @param {Sections} sec */
const store = (sec) => setShared(SECTIONS_KEY, storedSections(sec));

/** @param {Element} el */
const railCell = (el) => h_flex().flex_none().justify_center().child(el);

/**
 * The methods spaces.js gains. Never constructed: installSections copies them
 * onto its SpaceList, whose `pressed` and `over` are Herdr's own drag state.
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
  /** @type {Record<string, string[]> | undefined} sorted section (machine and id) -> its spaces in the order last drawn */
  drawnOrder;
  /** @type {number | undefined} sorted rows stay where they are until then (ms since 1970); Infinity while the pointer is on one */
  heldUntil;
  /** @type {((w: import("herdr").SpaceInfo) => number) | undefined} how much taller its PR lines make a space's row (prs.js) */
  prHeight;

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
      // The spaces in no section get a header once there are sections to tell them from.
      if (!mine.length && (loose || !empties)) continue;
      const folded = sec.folded.includes(id);
      const section = loose ? { id, name: LOOSE_NAME } : sec.list.find((s) => s.id === id);
      if (section && (!loose || sec.list.length)) {
        items.push(this.sectionHead(sec, section, mine.length, folded, t, collapsed, key));
        if (folded) continue;
      }
      if (sortOf(sec, id) === "agent") {
        active = this.sorted(mine, draw, items, collapsed, `${key}-${id}`) ?? active;
        continue;
      }
      for (const r of mine) {
        if (r.w.active) active = items.length;
        items.push(draw(r));
      }
    }
    return { items, active };
  }

  /**
   * Adds a sorted section's rows to `items`, busiest first, each sliding to
   * its place when the order changes. A worktree stays under its checkout.
   * While the pointer is on a sorted row, and for a moment after, nothing
   * moves: a row never leaves from under a click.
   * @param {Row[]} mine the section's rows, in the order dragged
   * @param {(row: Row) => Element} draw
   * @param {Element[]} items the list's children so far
   * @param {boolean} collapsed the sidebar is a narrow rail
   * @param {string} key the machine and section, to keep element ids apart
   * @returns {number | null} the active row's index among `items`, or null
   */
  sorted(mine, draw, items, collapsed, key) {
    /** @type {{ ids: string[], rows: Row[] }[]} */
    const units = [];
    for (const r of mine) {
      if (r.tree && units.length) {
        units[units.length - 1].ids.push(r.w.id);
        units[units.length - 1].rows.push(r);
      } else units.push({ ids: [r.w.id], rows: [r] });
    }
    const byLead = new Map(units.map((u) => [u.ids[0], u]));
    const wanted = byActivity(units, activityBySpace(agents())).map((u) => u.ids[0]);
    const before = (this.drawnOrder ??= {})[key];
    const order = before && Date.now() < (this.heldUntil ?? 0) ? heldOrder(before, wanted) : wanted;
    this.drawnOrder[key] = order;
    const rows = order.flatMap((lead) => byLead.get(lead)?.rows ?? []);
    /** @type {number | null} */
    let active = null;
    if (collapsed) {
      for (const r of rows) {
        if (r.w.active) active = items.length;
        items.push(draw(r));
      }
      return active;
    }
    // Each row is drawn at a `top` that slides when it changes. Empty blocks
    // of the rows' heights hold the room (and are what the list scrolls to);
    // the rows hang off a block of no height after them, so they are on top.
    const heights = rows.map((r) => (r.tree ? TREE_ROW : ROW) + (this.prHeight?.(r.w) ?? 0));
    const total = heights.reduce((sum, h) => sum + h, 0);
    let y = -total;
    const placed = rows.map((r, n) => {
      const el = div().id(`sorted-${key}-${r.w.id}`).absolute().left(0).right(0).top(y).h(heights[n])
        .transition("top", { duration: SLIDE, easing: "ease-out" })
        .on_hover((over, cx) => {
          // Leaving one row for the next mustn't let them go: held a moment longer.
          this.heldUntil = over ? Infinity : Date.now() + HOLD;
          if (!over) cx.timer.after(HOLD + 50, (later) => later.notify());
        })
        .child(draw(r));
      y += heights[n];
      return el;
    });
    rows.forEach((r, n) => {
      if (r.w.active) active = items.length;
      items.push(div().flex_none().h(heights[n]));
    });
    items.push(div().id(`sorted-${key}`).relative().flex_none().h(0).children(placed));
    return active;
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
   * A section's header. Click: fold or unfold. Right-click: its dialog (name,
   * sort, delete). Drop a space on it: into the section. Drag it onto another
   * header: the sections reorder. The one over the spaces in no section
   * (LOOSE) stays where it is: a space dropped on it leaves its section, a
   * header dropped on it goes just below.
   * @param {Sections} sec @param {Section} s @param {number} count @param {boolean} folded
   * @param {Theme} t @param {boolean} collapsed @param {string} key
   */
  sectionHead(sec, s, count, folded, t, collapsed, key) {
    const loose = s.id === LOOSE;
    const over = this.overSection === s.id;
    const target = this.pressed !== null && over;
    const from = this.movingSection ? sec.order.indexOf(this.movingSection) : -1;
    const here = sec.order.indexOf(s.id);
    const line = from !== -1 && from !== here && over;
    const byAgent = sortOf(sec, s.id) === "agent";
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
      if (target) store(assignSpace(read(), this.pressed, loose ? null : s.id));
      if (line) store(loose ? moveBelowLoose(read(), this.movingSection) : moveSection(read(), this.movingSection, s.id));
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
        .when(loose || from < here, (l) => l.bottom(0)).when(!loose && from > here, (l) => l.top(0))))
      .when(!loose, (el) => el.on_mouse_down("left", () => { this.movingSection = s.id; this.overSection = s.id; }))
      .on_mouse_move(move).on_mouse_up("left", up).on_click(toggle)
      .on_mouse_down("right", () => this.editSection(s.id))
      .child(svg(`mods/workspace-chrome/chevron-${folded ? "right" : "down"}.svg`).size(11).flex_none())
      .child(div().flex_1().truncate().font_medium().child(s.name))
      .when(byAgent, (el) => el.child(svg("mods/workspace-chrome/clock.svg").size(11).flex_none()
        .tooltip("Sorted by what its agents last did")))
      .child(div().flex_none().child(count ? String(count) : "empty"));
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
   * section, a section header dropped on it goes to the very top. Right-click:
   * how the spaces in no section are sorted (they have no header to ask on
   * while there are no sections).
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
      .on_mouse_down("right", () => this.editSection(LOOSE))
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
   * Opens the section dialog: for `section` (LOOSE: the spaces in none), or
   * for a new one holding the current space.
   * @param {string | null} section
   */
  editSection(section) {
    openOverlay({
      mod: "conductr-section", kind: "dialog", width: 380,
      ...(section ? { height: section === LOOSE ? 216 : 228, props: { section } } : { props: { space: spaces().find((s) => s.active)?.id } }),
    });
  }
}

/**
 * Adds the section methods to the spaces list.
 * @param {{ prototype: object }} view
 */
export function installSections(view) {
  for (const name of Object.getOwnPropertyNames(SectionMethods.prototype)) {
    if (name !== "constructor") Object.defineProperty(view.prototype, name, Object.getOwnPropertyDescriptor(SectionMethods.prototype, name));
  }
}
