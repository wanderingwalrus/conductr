// @ts-check
// The end of a space's row: how long its agents have been as they are
// ("12m"), then their status drawn as the agents list draws it: a spinner
// while one works, "!" when one needs you, a dot when one is done and waiting
// to be read. With the layout's "Ahead and behind" choice the counts show
// instead, and the status takes their place while there is one.

import { div, svg } from "gpui-kit";
import { agents, window } from "herdr";
import { ageText, markOf, sinceBySpace } from "./status-model.js";

/** @typedef {Record<string, `#${string}`>} Theme */

/** How often the list is drawn again so the times stay true. They are whole minutes. */
const AGE_EVERY = 30000;

/**
 * @param {unknown} status the space's most urgent agent status
 * @param {Theme} t
 * @returns {import("gpui-kit").Element | null} null when the row shows no status
 */
export function statusMark(status, t) {
  const mark = markOf(status);
  if (mark === "working") return svg("mods/workspace-chrome/spinner.svg").size(12).mx(1).flex_none().text_color(t.working).spin(900);
  if (mark === "blocked") {
    return div().size(14).flex_none().rounded(4).bg(/** @type {`#${string}`} */ (`${t.blocked}26`))
      .text_size(10.5).font_bold().text_color(t.blocked).flex().items_center().justify_center().child("!");
  }
  if (mark === "done") return div().size(7).mx(3).flex_none().rounded(4).bg(t.done);
  return null;
}

/**
 * Draws the list again every half minute while the window shows, so the
 * times move on with nothing else changing.
 * @param {import("gpui-kit").Context} cx
 */
export function startAges(cx) {
  cx.timer.every(AGE_EVERY, (cx) => { if (window()?.visible) cx.notify(); });
}

/**
 * A function giving a space's time as the row writes it, read once per draw.
 * @param {Theme} t
 * @returns {(space: string) => import("gpui-kit").Element | null} null for a space with no agents, or no time known
 */
export function ages(t) {
  const since = sinceBySpace(agents());
  const now = Date.now();
  return (space) => {
    const at = since[space];
    if (at === undefined) return null;
    return div().flex_none().text_size(11.5).text_color(t.dim).tooltip("How long its agents have been as they are").child(ageText(now - at));
  };
}
