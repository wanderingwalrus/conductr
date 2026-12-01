// @ts-check
// Name, rename or delete a section of the Spaces list (conductr-spaces draws them).
// props: { section?, space? }. No section: a new one, with `space` moved into it.
// What a section is and how it is stored: lib/sections.js.

import { View, div } from "gpui-kit";
import { v_flex, h_flex, InputState, Input } from "gpui-base";
import { props, closeOverlay, theme, shared, setShared, spaces } from "herdr";
import { SECTIONS_KEY, addSection, parseSections, removeSection, renameSection, storedSections } from "./lib/sections.js";

const read = () => parseSections(shared(SECTIONS_KEY));
/** @param {import("./lib/sections.js").Sections} sec */
const store = (sec) => setShared(SECTIONS_KEY, storedSections(sec));

/** @typedef {Record<string, `#${string}`>} Theme theme() as the color it is */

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

  /** @param {unknown} _props @param {import("gpui-kit").Context} cx */
  init(_props, cx) {
    const p = props() ?? {};
    this.section = read().list.find((x) => x.id === p.section) ?? null;
    this.space = typeof p.space === "string" ? p.space : null;
    this.name = InputState.new({ placeholder: "Section name", value: this.section?.name ?? "" });
    this.name.on("submit", () => this.save());
    this.handle = cx.focus_handle();
    this.name.focus();
    // The dialog takes the keyboard as it opens: take it back once it has.
    cx.timer.after(300, () => this.name.focus());
  }

  close() { closeOverlay(props().overlay); }

  save() {
    const name = this.name.value().trim();
    if (!name) return;
    if (this.section) store(renameSection(read(), this.section.id, name));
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
        if (e.key !== "escape") return;
        if (this.menu) { this.menu = false; cx.notify(); } else this.close();
        cx.stop_propagation();
      })
      .w_full().p(16).gap(12).bg(t.popover).text_color(t.foreground)
      .child(div().text_size(14).font_semibold().child(this.section ? "Section" : "New section"))
      .when(!this.section, (el) => el.child(div().text_size(12).text_color(t.dim)
        .child(`${starts ? `"${starts}" goes into it. ` : ""}Drag spaces onto its header to add more.`)))
      .child(Input.new(this.name).h(30).px(8).rounded(7).border_1().border_color(t.accent).bg(t.background)
        .text_size(13).text_color(t.foreground))
      .when(!this.section, (el) => el.child(this.placePicker(t)))
      .child(h_flex().gap(8).items_center()
        .when(Boolean(this.section), (el) => el.child(button("ss-delete", "Delete", false, () => this.remove())))
        .child(div().flex_1())
        .child(button("ss-cancel", "Cancel", false, () => this.close()))
        .child(button("ss-save", this.section ? "Rename" : "Create", true, () => this.save())));
  }
}
