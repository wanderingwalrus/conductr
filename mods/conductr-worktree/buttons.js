// @ts-check
// Cancel and Create / Remove buttons for the worktree dialog, like Herdr's
// confirm dialog: the same as esc and enter. main.js is Herdr's own worktree
// mod; this file is what was added.

import { h_flex } from "gpui-base";

/** @typedef {Record<string, `#${string}`>} Theme */

/**
 * @param {Theme} t
 * @param {string} id
 * @param {string} label
 * @param {object} look
 * @param {boolean} [look.main] the dialog's own action, filled in
 * @param {boolean} [look.danger] it deletes something: the warning color
 * @param {boolean} [look.disabled] shown, but not clickable
 * @param {(event: import("gpui-kit").ClickEvent, cx: import("gpui-kit").Context) => void} onClick
 */
export function dialogButton(t, id, label, { main = false, danger = false, disabled = false }, onClick) {
  const fill = danger ? t.blocked : t.solid;
  return h_flex()
    .id(id)
    .h(30)
    .px(14)
    .items_center()
    .rounded(8)
    .border_1()
    .border_color(main ? fill : t.input)
    .bg(main ? fill : t.raised)
    .text_color(main ? t.solid_foreground : t.foreground)
    .text_size(12)
    .child(label)
    .when(disabled, (el) => el.opacity(0.5))
    .when(!disabled, (el) => el.cursor_pointer().hover((s) => s.opacity(0.88)).on_click(onClick));
}
