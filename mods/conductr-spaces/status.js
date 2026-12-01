// @ts-check
// A space's agent status at the end of its row, drawn as the agents list
// draws it: a spinner while an agent works, "!" when one needs you, a dot when
// one is done and waiting to be read. It takes the place of the ahead/behind
// counts while it shows.

import { div, svg } from "gpui-kit";
import { markOf } from "./status-model.js";

/** @typedef {Record<string, `#${string}`>} Theme */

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
