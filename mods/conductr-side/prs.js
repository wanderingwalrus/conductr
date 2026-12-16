// @ts-check
// A line under a space's row for each pull request tracked on it: its number,
// whether it's open, and one icon for the worst thing
// still in its way: ✗ CI failing, ○ nobody has looked, 💬n comments the author
// hasn't answered, ↻ nobody has approved; ✓ ready, ✓ queued in the merge queue.
// Someone else's shows where I stand as its reviewer instead: an eye (mine to
// review), 💬n (my threads wait on the author), ↩ (answered: mine again), ✓ (I
// approved), or just its state, dim, when I'm not reviewing it.
// Open ones first, then drafts, merged, closed; the first five show.
// Click one to open it, right-click for a menu that stops tracking it, or all
// of the space's. A space's branch's own PR is found and added without being
// asked for; one taken off stays off.
// spaces.js is Herdr's own spaces list; this file is what was added, installed
// onto it. What a PR ref is, where they're stored and how the answer
// reads: prs-model.js. Agents add PRs with space-pr.sh, beside this file.
// Status comes from GitHub through `gh` (prs-github.js), unless the layout
// names its own command (`prStatus`), which can answer for other hosts too.

import { div, svg } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { checking, exec, hc, home, layoutOptions, machines, notify, openOverlay, props, setShared, shared, spaces, terminals } from "herdr";
import { parseOptions } from "./options-model.js";
import {
  ADD_LABEL, DISMISSED_KEY, PRS_KEY, REMOVE_LABEL, authorShort, needsMe, branchSpace, branchesToAsk, findsBranchPrs, inOrder, inboxOf, missingStatus,
  finished, parseRef, parseStatuses, parseStored, rowsByRef, statusCommand, toAsk, track, untrack, withFound, withoutClosed,
} from "./prs-model.js";
import { PR_FOUND_KEY, findable, parseFound } from "./lib/pr-search.js";
import { GH_ASK, GH_FIND, GH_QUERY, githubRef, githubRow, notFound } from "./prs-github.js";

/** @typedef {import("./prs-model.js").PrStatus} PrStatus */
/** @typedef {import("./prs-model.js").StoredPrs} StoredPrs */
/** @typedef {import("./prs-model.js").Row} Row */
/** @typedef {Record<string, `#${string}`>} Theme */
/** @typedef {import("gpui-kit").Context} Context */
/** @typedef {import("gpui-kit").Element} Element */
/** @typedef {import("herdr").SpaceInfo} SpaceInfo */

const MOD_DIR = "conductr-side";
/** The mod whose popup is a PR line's right-click menu. */
const MENU_MOD = "conductr-space-menu";
/** How often terminal labels are looked at for PRs to add or remove. */
const INBOX_EVERY = 2000;
/** How often the PRs shown are asked about again. */
const REFRESH_EVERY = 120000;
/** How many PRs `gh` is asked about at once. */
const GH_AT_ONCE = 4;
/** How long one `gh` request, and the layout's own command for the whole list, may take. */
const GH_TIMEOUT = 30000;
const COMMAND_TIMEOUT = 300000;
/** How often a space's branch is looked up again for a PR opened since, how many at once, and how long one may take. */
const FIND_EVERY = 300000;
const FIND_AT_ONCE = 2;
const FIND_TIMEOUT = 20000;
/** localStorage: the last answer, a JSON list of rows (prs-model.js parseStatuses), so a reload shows what was known while it asks again. */
const LAST_ANSWER = "space-prs.last";
/** Where a line's text starts: the row's padding, tile and gap in spaces.js, so it sits under the name. */
const INDENT = 35;

const read = () => parseStored(shared(PRS_KEY));
const readDismissed = () => parseStored(shared(DISMISSED_KEY));
/**
 * Writes whichever of the two lists changed.
 * @param {{ prs: StoredPrs, dismissed: StoredPrs }} now @param {{ prs: StoredPrs, dismissed: StoredPrs }} before
 */
function store(now, before) {
  if (JSON.stringify(now.prs) !== JSON.stringify(before.prs)) setShared(PRS_KEY, now.prs);
  if (JSON.stringify(now.dismissed) !== JSON.stringify(before.dismissed)) setShared(DISMISSED_KEY, now.dismissed);
}

/**
 * The folder in one of main.js's place keys, a JSON [machine, folder].
 * @param {string} key
 */
function placeOf(key) {
  try {
    const at = /** @type {unknown} */ (JSON.parse(key));
    return Array.isArray(at) && typeof at[1] === "string" ? at[1] : "";
  } catch {
    // Not one of its keys: no folder, so nothing is looked up.
    return "";
  }
}

/** @param {unknown} e */
const why = (e) => (e instanceof Error ? e.message : String(e));

/**
 * Puts what is known of each pull request where the picker searches it,
 * when that changed.
 * @param {Map<string, PrStatus>} statuses
 */
function publish(statuses) {
  const now = findable(statuses.values());
  if (JSON.stringify(now) !== JSON.stringify(parseFound(shared(PR_FOUND_KEY)))) setShared(PR_FOUND_KEY, now);
}

/**
 * Opens a link in the browser: macOS's `open`, else `xdg-open`.
 * @param {string} url
 */
async function openLink(url) {
  for (const opener of ["open", "xdg-open"]) {
    try {
      if ((await exec(opener, [url])).code === 0) return;
    } catch {
      // Not on this computer: the next one may be.
    }
  }
  throw new Error("Neither open nor xdg-open could open it.");
}

/**
 * How much of a merged or closed PR's line shows: it's done, so it steps back.
 * @param {import("gpui-kit").NativeElement} el
 */
const fade = (el) => el.opacity(0.6);
/** A PR line's height, and the room under a space's last one. */
const LINE = 18;
const UNDER = 3;
/** The room left of a line's number for the dot that says a PR waits on me: its width, and the gap after it. */
const GUTTER = 6;

/** @typedef {{ text: string, color: `#${string}` }} Part */
/** @typedef {import("./prs-model.js").Stage} Stage */
/** @typedef {import("./prs-model.js").Review} Review */
/**
 * What each part of a line looks like.
 * @param {Theme} t
 * @returns {{ state: Record<PrStatus["state"], Part>, stage: Record<Stage, Part & { tip: string }>, review: Record<Review, Part & { tip: string }> }}
 */
function looks(t) {
  return {
    state: {
      open: { text: "open", color: t.ansi2 },
      draft: { text: "draft", color: t.dim },
      // GitHub shows merged in purple; the accent is the theme's purple.
      merged: { text: "merged", color: t.accent },
      closed: { text: "closed", color: t.ansi1 },
    },
    stage: {
      ci: { text: "\u2717", color: t.ansi1, tip: "CI is failing" },
      unreviewed: { text: "\u25CB", color: t.dim, tip: "Nobody has reviewed or commented yet" },
      // The count is added where it's drawn.
      comments: { text: "\u{1F4AC}", color: t.ansi3, tip: "comment threads the author hasn't answered" },
      unapproved: { text: "\u21BB", color: t.dim, tip: "Comments answered; nobody has approved yet" },
      ready: { text: "\u2713", color: t.ansi2, tip: "Approved, every comment answered" },
      queued: { text: "\u2713 queued", color: t.ansi2, tip: "In the merge queue" },
    },
    review: {
      // Drawn as the eye, in the state's color.
      todo: { text: "", color: t.dim, tip: "Your review is asked for" },
      // The count is added where it's drawn.
      waiting: { text: "\u{1F4AC}", color: t.dim, tip: "of your threads wait on the author" },
      // The selector keeps the arrow a text glyph where a font would draw an emoji.
      answered: { text: "\u21A9\uFE0E", color: t.ansi3, tip: "Your comments are answered: yours to look at again" },
      approved: { text: "\u2713", color: t.ansi2, tip: "You approved it" },
      // Drawn as the state's word, dim.
      none: { text: "", color: t.dim, tip: "You aren't reviewing it" },
    },
  };
}

/**
 * The methods spaces.js gains. Never constructed: installPrs copies them onto
 * its SpaceList.
 */
class PrMethods {
  /** @type {Map<string, PrStatus>} what was said at the last ask, by ref */
  prStatus;
  /** @type {Map<string, Row>} the rows behind prStatus: a PR that isn't asked about again, or can't be reached, keeps its row */
  prRows;
  /** @type {boolean} the person has been told `gh` is missing */
  prWarned;
  /** @type {string} the refs asked about last, joined: a change asks again at once */
  prAsked;
  /** @type {number} when GitHub was last asked (ms) */
  prAskedAt;
  /** @type {boolean} an ask is under way */
  prAsking;
  /** @type {Set<string>} terminals whose inbox is being cleared */
  prClearing;
  /** @type {Set<string>} spaces whose "+N more" is open */
  prOpen;
  /** @type {number} how many lines the setting allowed when prOpen was last added to: a change shuts them all */
  prMost;
  /** @type {Map<string, { on: string, at: number }>} by space: the checkout and branch last looked up for a PR, and when (ms) */
  prFound;
  /** @type {boolean} a branch lookup is under way */
  prFinding;
  // What spaces.js keeps, read here: each space's place at its last look, and that place's git.
  /** @type {Record<string, string>} */
  at;
  /** @type {Record<string, unknown>} */
  git;

  /** @param {Context} cx */
  startPrs(cx) {
    this.prRows = this.lastAnswer();
    this.prStatus = this.statusesOf([...new Set(Object.values(read()).flat())]);
    publish(this.prStatus);
    this.prWarned = false;
    this.prAsked = "";
    this.prAskedAt = 0;
    this.prAsking = false;
    this.prClearing = new Set();
    this.prOpen = new Set();
    this.prMost = parseOptions(layoutOptions()).prLinesShown;
    this.prFound = new Map();
    this.prFinding = false;
    if (checking()) return;
    cx.timer.every(INBOX_EVERY, (cx) => {
      try {
        this.takeInboxes();
        this.findBranchPrs(cx);
        this.refreshPrs(cx);
      } catch (e) {
        console.log(`${MOD_DIR}: PRs: ${why(e)}`);
      }
    });
  }

  // Moves PRs agents put in their terminals' labels into the stored list, and
  // drops the lists of spaces that closed.
  takeInboxes() {
    const before = { prs: read(), dismissed: readDismissed() };
    let now = before;
    for (const terminal of terminals()) {
      const box = inboxOf(terminal);
      if (!box || this.prClearing.has(box.address)) continue;
      now = track(now.prs, now.dismissed, box.space, box.add);
      now = untrack(now.prs, now.dismissed, box.space, box.remove);
      this.prClearing.add(box.address);
      hc(["label", box.address, `${ADD_LABEL}=`, `${REMOVE_LABEL}=`])
        .then((r) => { if (r.code !== 0) console.log(`${MOD_DIR}: clearing ${box.address}'s PR labels: ${r.stderr.trim()}`); })
        .catch((e) => console.log(`${MOD_DIR}: clearing ${box.address}'s PR labels: ${why(e)}`))
        .finally(() => this.prClearing.delete(box.address));
    }
    // Only once this computer's spaces are all known, or a slow start would forget every list.
    if (machines().find((m) => m.name === null)?.layout === "ready") {
      const live = spaces().map((s) => s.id);
      now = { prs: withoutClosed(now.prs, live), dismissed: withoutClosed(now.dismissed, live) };
    }
    store(now, before);
  }

  /**
   * Looks up the PR for the branch each space on this computer is on, and adds
   * it to the space. Only `gh` is asked, so only GitHub's are found; without
   * `gh`, or signed out, nothing is.
   * @param {Context} cx
   */
  findBranchPrs(cx) {
    if (this.prFinding || !findsBranchPrs(props())) return;
    const on = spaces().flatMap((s) => {
      const key = this.at[s.id];
      if (s.machine || !key) return [];
      const b = branchSpace(s.id, placeOf(key), this.git[key]);
      return b ? [b] : [];
    });
    const due = branchesToAsk(on, this.prFound, Date.now(), FIND_EVERY);
    if (!due.length) return;
    this.prFinding = true;
    for (const b of due) this.prFound.set(b.space, { on: b.on, at: Date.now() });
    cx.spawn(async (cx) => {
      const worker = async () => {
        for (let b = due.shift(); b !== undefined; b = due.shift()) {
          try {
            const r = await exec("/bin/sh", ["-c", GH_FIND], { cwd: b.cwd, timeout: FIND_TIMEOUT });
            const ref = r.code === 0 ? parseRef(r.stdout.trim()) : null;
            if (!ref) continue;
            const before = { prs: read(), dismissed: readDismissed() };
            store({ prs: withFound(before.prs, before.dismissed, b.space, ref), dismissed: before.dismissed }, before);
          } catch (e) {
            console.log(`${MOD_DIR}: looking up ${b.cwd}'s PR: ${why(e)}`);
          }
        }
      };
      try {
        await Promise.all(Array.from({ length: FIND_AT_ONCE }, worker));
      } finally {
        this.prFinding = false;
      }
      cx.notify();
    });
  }

  /**
   * Asks about every tracked PR: when the list changed, else every
   * REFRESH_EVERY.
   * @param {Context} cx
   */
  refreshPrs(cx) {
    const refs = [...new Set(Object.values(read()).flat())];
    const asked = refs.join(" ");
    if (this.prAsking || !refs.length || (asked === this.prAsked && Date.now() - this.prAskedAt < REFRESH_EVERY)) return;
    this.prAsking = true;
    this.prAsked = asked;
    this.prAskedAt = Date.now();
    const command = statusCommand(props(), home());
    cx.spawn(async (cx) => {
      try {
        this.prRows = command ? await this.askCommand(command, refs) : await this.askGithub(refs);
        this.prStatus = this.statusesOf(refs);
        publish(this.prStatus);
        try {
          localStorage.setItem(LAST_ANSWER, JSON.stringify([...this.prRows.values()]));
        } catch (e) {
          console.log(`${MOD_DIR}: saving PR statuses: ${why(e)}`);
        }
      } catch (e) {
        console.log(`${MOD_DIR}: PR statuses: ${why(e)}`);
      } finally {
        this.prAsking = false;
      }
      cx.notify();
    });
  }

  /**
   * The layout's own command's answer for every ref, in one run.
   * @param {string[]} command @param {string[]} refs
   * @returns {Promise<Map<string, Row>>}
   */
  async askCommand(command, refs) {
    const r = await exec(command[0], [...command.slice(1), ...refs], { timeout: COMMAND_TIMEOUT });
    if (r.code !== 0) console.log(`${MOD_DIR}: ${command[0]}: ${r.stderr.trim()}`);
    return rowsByRef(r.stdout);
  }

  /**
   * GitHub's answer for each ref, a few at a time. A PR that can't be reached
   * this time (offline, signed out) keeps the row it had.
   * @param {string[]} refs
   * @returns {Promise<Map<string, Row>>}
   */
  async askGithub(refs) {
    /** @type {Map<string, Row>} */
    const rows = new Map(refs.flatMap((ref) => {
      const row = this.prRows.get(ref);
      return row ? [[ref, row]] : [];
    }));
    const waiting = toAsk(refs, this.prStatus);
    let noGh = false;
    const worker = async () => {
      for (let ref = waiting.shift(); ref !== undefined; ref = waiting.shift()) {
        const at = githubRef(ref);
        if (!at) continue; // another host's: only the layout's own command can answer
        try {
          const r = await exec("/bin/sh", ["-c", GH_ASK, "sh", GH_QUERY, at.owner, at.name, String(at.number)], { timeout: GH_TIMEOUT });
          if (r.code === 0) rows.set(ref, githubRow(ref, r.stdout));
          else if (r.code === 127) noGh = true;
          else if (!rows.has(ref)) rows.set(ref, notFound(ref));
        } catch (e) {
          console.log(`${MOD_DIR}: asking GitHub about ${ref}: ${why(e)}`);
        }
      }
    };
    await Promise.all(Array.from({ length: GH_AT_ONCE }, worker));
    if (noGh && !this.prWarned) {
      this.prWarned = true;
      notify({ title: "Pull request lines need gh", body: "Install GitHub's gh and run: gh auth login", level: "warning" });
    }
    return rows;
  }

  /**
   * Each ref's status from the rows held.
   * @param {string[]} refs
   */
  statusesOf(refs) {
    return parseStatuses(JSON.stringify([...this.prRows.values()]), refs);
  }

  /**
   * The rows of the last answer, kept across a reload.
   * @returns {Map<string, Row>}
   */
  lastAnswer() {
    /** @type {string} */
    let saved = "";
    try {
      saved = localStorage.getItem(LAST_ANSWER) ?? "";
    } catch {
      // No storage here (a private window, cleared data): start from nothing.
    }
    return rowsByRef(saved);
  }

  /**
   * A PR line's right-click menu: stop tracking it, the space's merged and
   * closed ones, or all of the space's.
   * @param {string} space @param {PrStatus} pr
   */
  prMenu(space, pr) {
    // A popup is as tall as its rows; height is only the most.
    openOverlay({ mod: MENU_MOD, kind: "popup", width: 250, height: 120, props: { target: { id: space }, pr: pr.ref, finished: finished(read()[space] ?? [], this.prStatus) } });
  }

  /**
   * The PR lines a space shows: `shown` of `refs`, and whether a line under
   * them opens or shuts the rest.
   * @param {SpaceInfo} w
   */
  prLines(w) {
    const { prLines, prLinesShown: most } = parseOptions(layoutOptions());
    // A space opened with "+N more" shows every line whatever the setting says,
    // so a new choice in Settings would seem to do nothing there: it shuts them.
    if (most !== this.prMost) {
      this.prMost = most;
      this.prOpen.clear();
    }
    const refs = prLines ? inOrder(read()[w.id] ?? [], this.prStatus) : [];
    const open = this.prOpen.has(w.id);
    const shown = open || refs.length <= most ? refs : refs.slice(0, most);
    const more = refs.length - shown.length;
    return { refs, shown, more, open, toggle: more > 0 || (open && refs.length > most) };
  }

  /**
   * How much taller its PR lines make a space's row.
   * @param {SpaceInfo} w
   */
  prHeight(w) {
    const { refs, shown, toggle } = this.prLines(w);
    return refs.length ? (shown.length + (toggle ? 1 : 0)) * LINE + UNDER : 0;
  }

  /**
   * A space's row with a line for each PR under it.
   * @param {Element} row @param {SpaceInfo} w @param {Theme} t
   * @returns {Element}
   */
  withPrs(row, w, t) {
    const { refs, shown, more, open, toggle } = this.prLines(w);
    if (!refs.length) return row;
    const look = looks(t);
    return v_flex().flex_none().pb(UNDER)
      .child(row)
      .children(shown.map((ref) => this.prLine(w.id, this.prStatus.get(ref) ?? null, ref, look, t)))
      .when(toggle, (el) => el.child(
        div().id(`space-prs-more-${w.id}`).h(LINE).pl(INDENT).flex().items_center().text_size(11).text_color(t.dim)
          .rounded(6).cursor_pointer().hover((s) => s.bg(t.hover).text_color(t.foreground))
          .on_click((_e, cx) => { open ? this.prOpen.delete(w.id) : this.prOpen.add(w.id); cx.notify(); })
          .child(open ? "fewer" : `+${more} more`)));
  }

  /**
   * What someone else's open PR shows between its author and its title: one
   * mark for where I stand as its reviewer, and ✗ while a review would meet
   * failing CI.
   * @param {PrStatus} pr @param {ReturnType<typeof looks>} look @param {Theme} t
   * @returns {Element[]}
   */
  reviewMarks(pr, look, t) {
    if (!pr.review) return [];
    const state = look.state[pr.state];
    const mark = look.review[pr.review];
    if (pr.review === "none") return [div().flex_none().text_color(mark.color).child(state.text)];
    const first = pr.review === "todo" ? svg(`mods/${MOD_DIR}/eye.svg`).size(12).flex_none().text_color(state.color)
      : div().flex_none().text_color(mark.color).child(`${mark.text}${pr.review === "waiting" ? pr.myThreads : ""}`);
    const failing = pr.checks === "fail" && pr.review !== "approved";
    return failing ? [first, div().flex_none().text_color(t.ansi1).child(look.stage.ci.text)] : [first];
  }

  /**
   * One PR's line.
   * @param {string} space @param {PrStatus | null} known null until there is an answer
   * @param {string} ref @param {ReturnType<typeof looks>} look @param {Theme} t
   */
  prLine(space, known, ref, look, t) {
    const pr = known ?? missingStatus(ref);
    const state = look.state[pr.state];
    const stage = pr.stage ? look.stage[pr.stage] : null;
    const closed = pr.state === "merged" || pr.state === "closed";
    // Done as far as I'm concerned too: one I approved steps back with them.
    const quiet = closed || pr.review === "approved";
    const review = pr.review ? look.review[pr.review] : null;
    const reviewTip = !review ? "" : pr.review === "waiting" ? `${pr.myThreads} ${review.tip}` : review.tip;
    const where = pr.bitbucket ? "Bitbucket" : "GitHub";
    // gh only knows GitHub: another host's PR needs the layout's own command.
    const unasked = pr.bitbucket && !statusCommand(props(), home());
    const who = pr.mine === false ? authorShort(pr.author) : "";
    const stageTip = !stage ? "" : pr.stage === "comments" ? `${pr.unanswered} ${stage.tip}` : stage.tip;
    const tip = unasked ? `${ref}: ${where} needs a prStatus command in the layout (see RECIPE.md)`
      : known === null ? `${ref}: asking ${where}` : pr.missing ? `${ref}: ${where} has no such PR, or it can't be read${pr.bitbucket ? "" : " (try: gh auth status)"}`
      // A reviewer's line shows neither the state's word nor conflicts: they are said here.
      : `${pr.title}\n${ref}${review ? `\n${pr.state === "draft" ? "Draft" : "Open"}` : ""}${stageTip ? `\n${stageTip}` : ""}${
        pr.changes ? "\nChanges requested" : ""}${review && pr.conflicts ? "\nHas conflicts" : ""}${
        pr.mine ? "\nYours" : pr.author ? `\nBy ${pr.author}` : ""}${
        reviewTip ? `\n${reviewTip}` : needsMe(pr) ? "\nWaiting on you" : ""}`;
    return h_flex().id(`space-pr-${space}-${ref}`).h(LINE).flex_none().pl(INDENT - 2 * GUTTER).pr(8).gap(GUTTER).items_center()
      .text_size(11).text_color(t.dim).rounded(6).cursor_pointer()
      .hover((s) => s.bg(t.hover))
      .tooltip(tip)
      .on_click(() => {
        openLink(pr.ref).catch((e) => notify({ title: `Couldn't open #${pr.number}`, body: why(e), level: "error" }));
      })
      .on_mouse_down("right", () => this.prMenu(space, pr))
      // A dot when it waits on me. Mine: a bright number. Someone else's: dim, with who wrote it.
      .child(h_flex().w(GUTTER).flex_none().justify_center().when(needsMe(pr), (el) => el.child(
        div().size(4).rounded(2).bg(t.foreground))))
      .child(div().flex_none().text_color(pr.mine === true ? t.foreground : pr.mine === false ? t.dim : t.muted).when(quiet, fade).child(`#${pr.number}`))
      .when(Boolean(who), (el) => el.child(div().flex_none().when(quiet, fade).child(`@${who}`)))
      .when(unasked, (el) => el.child(div().flex_none().child("no status")))
      .when(known === null && !unasked, (el) => el.child(div().flex_none().child("…")))
      .when(pr.missing && known !== null && !unasked, (el) => el.child(div().flex_none().text_color(t.ansi1).child("not found")))
      .when(!pr.missing, (el) => el
        .children(pr.review ? this.reviewMarks(pr, look, t) : [
          // A merged PR is faded but its "merged" stays bright, as GitHub shows it.
          div().flex_none().text_color(state.color).when(pr.state === "closed", fade).child(state.text),
          ...(stage ? [div().flex_none().text_color(stage.color).child(`${stage.text}${pr.stage === "comments" ? pr.unanswered : ""}`)] : []),
          ...(pr.conflicts ? [div().flex_none().text_color(t.ansi1).when(closed, fade).child("conflicts")] : []),
        ])
        .child(div().flex_1().min_w(0).truncate().when(quiet, fade).child(pr.title.replace(/^\[[A-Z][A-Z0-9]+-\d+\]\s*/, ""))));
  }
}

/**
 * Adds the PR methods to the spaces list.
 * @param {{ prototype: object }} view
 */
export function installPrs(view) {
  for (const name of Object.getOwnPropertyNames(PrMethods.prototype)) {
    if (name !== "constructor") Object.defineProperty(view.prototype, name, Object.getOwnPropertyDescriptor(PrMethods.prototype, name));
  }
}
