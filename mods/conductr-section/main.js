// @ts-check
// Name, rename, sort or delete a section of the Spaces list (conductr-side draws them).
// props: { section?, space? }. No section: a new one, with `space` moved into it.
// section "loose": the spaces in no section, which can only be sorted.
// What a section is and how it is stored: lib/sections.js.

import { View, div } from "gpui-kit";
import { v_flex, h_flex, InputState, Input } from "gpui-base";
import { props, closeOverlay, theme, shared, setShared, spaces } from "herdr";
import { LOOSE, LOOSE_NAME, SECTIONS_KEY, addSection, parseSections, removeSection, renameSection, setSort, sortOf, storedSections } from "./lib/sections.js";

const read = () => parseSections(shared(SECTIONS_KEY));
/** @param {import("./lib/sections.js").Sections} sec */
const store = (sec) => setShared(SECTIONS_KEY, storedSections(sec));

/** @typedef {Record<string, `#${string}`>} Theme theme() as the color it is */
/** @typedef {import("./lib/sections.js").Sort} Sort */

/** The sort choices, in the order offered: what each is called and what it does. */
const SORTS = /** @type {{ sort: Sort, label: string, says: string }[]} */ ([
  { sort: "manual", label: "As dragged", says: "Spaces stay where you drag them." },
  { sort: "agent", label: "By agent", says: "Spaces whose agents need you come first, then the ones whose agents last changed. Rows hold still while the pointer is on them." },
]);

/** @param {boolean} below */
const where = (below) => `${below ? "Below" : "Above"} the loose spaces`;

export default class SpaceSection extends View {
  /** @type {import("./lib/sections.js").Section | null} the one being edited; null: a new one */
  section = null;
  /** @type {string | null} the space a new section starts with */
  space = null;
  /** A new section goes below the loose spaces, not above. */
  below = false;
  /** The above / below list is open. */
  menu = false;
  /** It is the spaces in no section: no name to change, nothing to delete. */
  loose = false;
  /** @type {Sort} the order chosen for its spaces */
  sort = "manual";

  /** @param {unknown} _props @param {import("gpui-kit").Context} cx */
  init(_props, cx) {
    const p = props() ?? {};
    this.loose = p.section === LOOSE;
    this.section = read().list.find((x) => x.id === p.section) ?? null;
    this.sort = sortOf(read(), this.loose ? LOOSE : this.section?.id ?? "");
    this.space = typeof p.space === "string" ? p.space : null;
    this.name = InputState.new({ placeholder: "Section name", value: this.section?.name ?? "" });
    this.name.on("submit", () => this.save());
    this.handle = cx.focus_handle();
    if (this.loose) {
      this.handle.focus();
      return;
    }
    this.name.focus();
    // The dialog takes the keyboard as it opens: take it back once it has.
    cx.timer.after(300, () => this.name.focus());
  }

  close() { closeOverlay(props().overlay); }

  save() {
    if (this.loose) {
      store(setSort(read(), LOOSE, this.sort));
      this.close();
      return;
    }
    const name = this.name.value().trim();
    if (!name) return;
    if (this.section) store(setSort(renameSection(read(), this.section.id, name), this.section.id, this.sort));
    else store(addSection(read(), { id: `sec-${Date.now().toString(36)}`, name }, { below: this.below, space: this.space }));
    this.close();
  }

  remove() {
    if (!this.section) return;
    store(removeSection(read(), this.section.id));
    this.close();
  }

  /**
   * Where a new section goes: a quiet dropdown under the name.
   * @param {Theme} t
   */
  placePicker(t) {
    const toggle = h_flex().id("ss-where").self_start().h(22).px(6).gap(4).items_center().rounded(6)
      .text_size(11.5).text_color(t.dim).cursor_pointer()
      .when(this.menu, (el) => el.bg(t.hover)).hover((st) => st.bg(t.hover).text_color(t.muted))
      .on_click((_e, cx) => { this.menu = !this.menu; cx.notify(); })
      .child(where(this.below))
      .child(div().child(this.menu ? "▴" : "▾"));
    const picker = v_flex().gap(4).mt(-6).child(toggle);
    if (!this.menu) return picker;
    return picker.child(v_flex().self_start().p(4).gap(1).rounded(8).border_1().border_color(t.input).bg(t.popover)
      .children([false, true].map((below) => h_flex().id(`ss-where-${below}`).h(26).px(10).items_center().rounded(6)
        .text_size(12).cursor_pointer()
        .bg(this.below === below ? t.selected : t.popover).hover((st) => st.bg(t.hover))
        .on_click((_e, cx) => { this.below = below; this.menu = false; this.name.focus(); cx.notify(); })
        .child(where(below)))));
  }

  /**
   * How the section's spaces are ordered: one of two, and what the chosen one does.
   * @param {Theme} t
   */
  sortPicker(t) {
    return v_flex().gap(6)
      .child(h_flex().gap(8).items_center()
        .child(div().flex_1().text_size(12).text_color(t.muted).child("Order"))
        .child(h_flex().p(2).gap(2).rounded(8).border_1().border_color(t.input)
          .children(SORTS.map(({ sort, label }) => h_flex().id(`ss-sort-${sort}`).h(24).px(10).items_center().rounded(6)
            .text_size(12).cursor_pointer()
            .when(this.sort === sort, (el) => el.bg(t.selected).text_color(t.foreground))
            .when(this.sort !== sort, (el) => el.text_color(t.dim).hover((st) => st.bg(t.hover)))
            .on_click((_e, cx) => { this.sort = sort; cx.notify(); })
            .child(label)))))
      .child(div().text_size(11.5).text_color(t.dim).child(SORTS.find((x) => x.sort === this.sort)?.says ?? ""));
  }

  render() {
    const t = /** @type {Theme} */ (theme());
    /** @param {string} id @param {string} text @param {boolean} primary @param {() => void} action */
    const button = (id, text, primary, action) => h_flex().id(id).h(30).px(12).items_center().rounded(7).cursor_pointer()
      .text_size(12.5).font_medium().hover((s) => s.opacity(0.88)).on_click(() => action())
      .when(primary, (el) => el.bg(t.solid).text_color(t.solid_foreground))
      .when(!primary, (el) => el.border_1().border_color(t.input).text_color(t.muted))
      .child(text);
    // The space may not be the current one: the Spaces list's menu opens this for the one clicked.
    const starts = spaces().find((s) => s.id === this.space)?.name;
    return v_flex().id("conductr-section").track_focus(this.handle)
      .on_key_down((e, cx) => {
        if (e.key === "enter" && this.loose) this.save();
        else if (e.key !== "escape") return;
        else if (this.menu) { this.menu = false; cx.notify(); } else this.close();
        cx.stop_propagation();
      })
      .w_full().p(16).gap(12).bg(t.popover).text_color(t.foreground)
      .child(div().text_size(14).font_semibold().child(this.loose ? LOOSE_NAME : this.section ? "Section" : "New section"))
      .when(this.loose, (el) => el.child(div().text_size(12).text_color(t.dim).child("The spaces in no section.")))
      .when(!this.section && !this.loose, (el) => el.child(div().text_size(12).text_color(t.dim)
        .child(`${starts ? `"${starts}" goes into it. ` : ""}Drag spaces onto its header to add more.`)))
      .when(!this.loose, (el) => el.child(Input.new(this.name).h(30).px(8).rounded(7).border_1().border_color(t.accent).bg(t.background)
        .text_size(13).text_color(t.foreground)))
      .when(!this.section && !this.loose, (el) => el.child(this.placePicker(t)))
      .when(Boolean(this.section) || this.loose, (el) => el.child(this.sortPicker(t)))
      .child(h_flex().gap(8).items_center()
        .when(Boolean(this.section), (el) => el.child(button("ss-delete", "Delete", false, () => this.remove())))
        .child(div().flex_1())
        .child(button("ss-cancel", "Cancel", false, () => this.close()))
        .child(button("ss-save", this.section || this.loose ? "Save" : "Create", true, () => this.save())));
  }
}
