// @ts-check
// The PRs a space tracks, and what GitHub or Bitbucket says about them. Pure:
// no herdr or gpui imports, so it runs under `node --test` (test/space-prs.test.js).
//
// An agent adds a PR by putting it in a label on its own terminal
// (space-pr.sh, beside this file). The label is an inbox: the Spaces view
// moves what is in it into PRS_KEY under the terminal's space, then clears it,
// so a PR removed from the list doesn't come back from a label still holding
// it. Their status comes from GitHub through `gh` (prs-github.js), or from the
// layout's own command (statusCommand), as a list of rows: see parseStatuses.
// What a link is and how the stored lists change: lib/pr-list.js, which the
// space menu shares.

import { parseRef, parseRefs } from "./lib/pr-list.js";

export {
  DISMISSED_KEY, PRS_KEY, changeSpace, parseRef, parseRefs, parseStored, track, untrack, withFound, withoutClosed,
} from "./lib/pr-list.js";

/** @typedef {import("./lib/pr-list.js").StoredPrs} StoredPrs */
/** Terminal labels the inbox uses: PR URLs or owner/repo#n, separated by spaces. */
export const ADD_LABEL = "prs.add";
export const REMOVE_LABEL = "prs.rm";
/** Herdr's label naming the space a terminal is in. */
export const SPACE_LABEL = "herdr.space";

/**
 * What the line shows for one PR. `missing`: there's no such PR, or it
 * couldn't be read (auth).
 * @typedef {object} PrStatus
 * @property {string} ref     its URL, as stored
 * @property {number} number
 * @property {boolean} bitbucket
 * @property {string} title
 * @property {"draft" | "open" | "merged" | "closed"} state
 * @property {"pass" | "fail" | "running" | "none"} checks
 * @property {number} unanswered  open threads someone other than the author started, that the author hasn't answered
 * @property {boolean} approved   at least one reviewer approved
 * @property {boolean} changes    a reviewer asked for changes
 * @property {boolean} reviewed   a person other than the author (not a bot) has reviewed or commented
 * @property {boolean} queued     it's in GitHub's merge queue
 * @property {Stage | null} stage  the one thing the line shows about it (null: merged, closed or unknown)
 * @property {boolean} conflicts
 * @property {number} updated  when it last changed (ms since 1970); 0: not known
 * @property {boolean | null} mine  whoever is looking wrote it; null: the source doesn't say
 * @property {string} author       who wrote it, "" when not known
 * @property {Review | null} review  where whoever is looking stands as its reviewer; null: it is theirs, it is over, or the source doesn't say
 * @property {number} myThreads    open threads whoever is looking started that the author hasn't answered
 * @property {boolean} missing
 */

/**
 * Where an open PR stands, worst first: CI failing, nobody has looked, comments
 * the author hasn't answered, nobody has approved, ready, in the merge queue.
 * @typedef {"ci" | "unreviewed" | "comments" | "unapproved" | "ready" | "queued"} Stage
 */

/**
 * Where whoever is looking stands as a reviewer of someone else's open PR.
 * "todo": asked, nothing said yet. "waiting": the author owes an answer on a
 * thread of theirs. "answered": they have commented, nothing of theirs waits,
 * and they haven't approved. "approved". "none": not asked, nothing said.
 * @typedef {"todo" | "waiting" | "answered" | "approved" | "none"} Review
 */
const REVIEWS = /** @type {const} */ (["todo", "answered", "waiting", "approved", "none"]);

/**
 * A row's `myReview`, or what an older row's `reviewing` says of it.
 * @param {Row} item
 * @returns {Review | null}
 */
function reviewOf(item) {
  const said = REVIEWS.find((r) => r === item.myReview);
  return said ?? (item.reviewing === true ? "todo" : null);
}

/** @param {unknown} v @returns {v is Record<string, unknown>} */
const isRecord = (v) => typeof v === "object" && v !== null && !Array.isArray(v);

/**
 * One terminal's inbox: its space and the refs to add and remove, or null
 * when it holds nothing or isn't in a space on this computer.
 * @param {unknown} terminal a terminals() entry
 * @returns {{ address: string, space: string, add: string[], remove: string[] } | null}
 */
export function inboxOf(terminal) {
  if (!isRecord(terminal) || !isRecord(terminal.labels)) return null;
  const { address } = terminal;
  const labels = terminal.labels;
  const space = labels[SPACE_LABEL];
  if (typeof address !== "string" || address.includes("/") || typeof space !== "string" || !space) return null;
  if (!(ADD_LABEL in labels) && !(REMOVE_LABEL in labels)) return null;
  return { address, space, add: parseRefs(labels[ADD_LABEL]), remove: parseRefs(labels[REMOVE_LABEL]) };
}

/**
 * A PR's status before, or without, an answer about it.
 * @param {string} ref a stored ref (parseRef's form)
 * @returns {PrStatus}
 */
export function missingStatus(ref) {
  return {
    ref, number: Number(/(\d+)$/.exec(ref)?.[1] ?? 0), bitbucket: ref.startsWith("https://bitbucket.org/"), title: "",
    state: "open", checks: "none", unanswered: 0, approved: false, changes: false, reviewed: false, queued: false,
    stage: null, conflicts: false, updated: 0, mine: null, author: "", review: null, myThreads: 0, missing: true,
  };
}

/** @param {unknown} v */
const count = (v) => (typeof v === "number" && Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);

/** @param {unknown} date an ISO date @returns {number} ms since 1970; 0 for anything else */
function when(date) {
  const ms = typeof date === "string" ? Date.parse(date) : NaN;
  return Number.isFinite(ms) && ms > 0 ? ms : 0;
}

/** @param {unknown} state @returns {PrStatus["state"] | null} */
function stateOf(state) {
  if (state === "OPEN") return "open";
  if (state === "DRAFT") return "draft";
  if (state === "MERGED") return "merged";
  // Bitbucket's own words for a PR that won't merge, too.
  if (state === "CLOSED" || state === "DECLINED" || state === "SUPERSEDED") return "closed";
  return null;
}

/**
 * The layout's own status command, or null to ask GitHub through `gh`:
 * `"props": { "prStatus": ["my-pr-status", "--json"] }` on the spaces block.
 * It is run with the tracked PRs' URLs added as arguments and prints the rows
 * parseStatuses reads. A leading `~/` is the home folder.
 * @param {unknown} props the block's props() from the layout
 * @param {string} home
 * @returns {string[] | null}
 */
export function statusCommand(props, home) {
  const argv = isRecord(props) ? props.prStatus : null;
  if (!Array.isArray(argv) || !argv.length) return null;
  if (!argv.every((a) => typeof a === "string" && a !== "" && !/[\x00-\x1F\x7F]/.test(a))) return null;
  return argv.map((a) => (a.startsWith("~/") ? `${home}${a.slice(1)}` : a));
}

/**
 * Whether each space's branch is looked up for its own pull request. On unless
 * the layout says `"props": { "branchPrs": false }` on the spaces block.
 * @param {unknown} props the block's props() from the layout
 */
export function findsBranchPrs(props) {
  return !(isRecord(props) && props.branchPrs === false);
}

/** Branches that are never one pull request's: not looked up. */
const TRUNKS = new Set(["main", "master", "(detached)", ""]);

/**
 * @typedef {object} BranchSpace a space on a branch that may have a pull request
 * @property {string} space  its id
 * @property {string} cwd    a folder in the checkout
 * @property {string} on     the checkout and branch as one text: a change means a new lookup
 */

/**
 * The space as findBranches wants it, or null when it's on no branch worth
 * asking about (not in git, on main, detached).
 * @param {string} space @param {string} cwd @param {unknown} git what the Spaces view knows of the folder's git
 * @returns {BranchSpace | null}
 */
export function branchSpace(space, cwd, git) {
  if (!isRecord(git) || typeof git.branch !== "string" || TRUNKS.has(git.branch) || !cwd) return null;
  return { space, cwd, on: `${typeof git.repo === "string" ? git.repo : ""} ${git.branch}` };
}

/**
 * The spaces whose branch is due a lookup: one that changed branch, or was
 * last asked `every` ms ago or more (a pull request may have been opened since).
 * @param {BranchSpace[]} list @param {Map<string, { on: string, at: number }>} asked by space
 * @param {number} now @param {number} every
 * @returns {BranchSpace[]}
 */
export function branchesToAsk(list, asked, now, every) {
  return list.filter((b) => {
    const was = asked.get(b.space);
    return !was || was.on !== b.on || now - was.at >= every;
  });
}

/** @typedef {Record<string, unknown>} Row what a status source says about one PR: see parseStatuses */

/**
 * The rows of a status answer that found their PR, by ref. Anything else in
 * it, and anything that isn't such an answer, is left out.
 * @param {unknown} text a JSON list of rows
 * @returns {Map<string, Row>}
 */
export function rowsByRef(text) {
  /** @type {unknown} */
  let body = null;
  try {
    body = JSON.parse(String(text));
  } catch {
    // Not JSON (the command failed before printing): no rows.
  }
  /** @type {Map<string, Row>} */
  const byRef = new Map();
  for (const item of Array.isArray(body) ? body : []) {
    const ref = isRecord(item) ? parseRef(item.url) : null;
    if (ref && isRecord(item) && item.found === true) byRef.set(ref, item);
  }
  return byRef;
}

/**
 * The refs worth asking about again: a merged PR never changes, so what is
 * known about it stands, once that says who wrote it (an answer kept from
 * before lines told mine from others' doesn't).
 * @param {string[]} refs @param {Map<string, PrStatus>} statuses
 * @returns {string[]}
 */
export function toAsk(refs, statuses) {
  return refs.filter((ref) => statuses.get(ref)?.state !== "merged" || !statuses.get(ref)?.author);
}

/**
 * Each ref's status from a status answer: a JSON list of rows
 * { url, found, title, state: "OPEN" | "DRAFT" | "MERGED" | "CLOSED", decision,
 *   passed, failed: string[], pending, unanswered, approvals, reviewed, queued,
 *   reviewers: { name: state }, conflicts, updated: an ISO date,
 *   author, mine, reviewing, myReview: "todo" | "waiting" | "answered" |
 *   "approved" | "none", myThreads }.
 * A ref it says nothing usable about is missing. Without `approvals`, GitHub's
 * own review decision says whether it's approved; without `reviewed`, it
 * counts as reviewed; without `updated`, when it changed isn't known; without
 * `mine`, lines aren't told apart (`mine`: whoever runs the command wrote it;
 * `reviewing`: they are asked to review it; `myReview`: where they stand as
 * its reviewer, see Review; `myThreads`: open threads they started that the
 * author hasn't answered). Without `myReview`, `reviewing` alone says "todo".
 * @param {string} stdout @param {string[]} refs
 * @returns {Map<string, PrStatus>}
 */
export function parseStatuses(stdout, refs) {
  const byRef = rowsByRef(stdout);
  /** @type {Map<string, PrStatus>} */
  const out = new Map();
  for (const ref of refs) {
    const item = byRef.get(ref);
    const state = item ? stateOf(item.state) : null;
    const base = missingStatus(ref);
    if (!item || !state) {
      out.set(ref, base);
      continue;
    }
    const live = state === "open" || state === "draft";
    const failed = Array.isArray(item.failed) ? item.failed.length : count(item.failed);
    /** @type {PrStatus["checks"]} */
    const checks = failed ? "fail" : count(item.pending) ? "running" : count(item.passed) ? "pass" : "none";
    const reviewers = isRecord(item.reviewers) ? Object.values(item.reviewers) : [];
    const approved = "approvals" in item ? count(item.approvals) > 0 : item.decision === "APPROVED";
    const changes = item.decision === "CHANGES_REQUESTED" || reviewers.includes("changes_requested");
    const unanswered = live ? count(item.unanswered) : 0;
    const reviewed = item.reviewed !== false;
    const queued = live && item.queued === true;
    const mine = typeof item.mine === "boolean" ? item.mine : null;
    const review = live && mine === false ? reviewOf(item) : null;
    out.set(ref, {
      ...base,
      title: typeof item.title === "string" ? item.title : "",
      state,
      checks: live ? checks : "none",
      unanswered,
      approved,
      changes: live && changes,
      reviewed,
      queued,
      stage: live ? stageOf({ failing: checks === "fail", queued, reviewed, unanswered, approved }) : null,
      conflicts: live && item.conflicts === true,
      updated: when(item.updated),
      mine,
      author: typeof item.author === "string" ? item.author.replace(/[\x00-\x1F\x7F]/g, "").trim() : "",
      review,
      myThreads: review ? count(item.myThreads) : 0,
      missing: false,
    });
  }
  return out;
}

/**
 * The one stage an open PR is at: the worst thing still in its way. In the
 * merge queue it has passed review, so only failing CI outranks that.
 * @param {{ failing: boolean, queued: boolean, reviewed: boolean, unanswered: number, approved: boolean }} pr
 * @returns {Stage}
 */
export function stageOf({ failing, queued, reviewed, unanswered, approved }) {
  if (failing) return "ci";
  if (queued) return "queued";
  if (!reviewed && !approved) return "unreviewed";
  if (unanswered > 0) return "comments";
  if (!approved) return "unapproved";
  return "ready";
}

/** The order a space's lines come in: by state, then by stage, worst first. */
const STATES = /** @type {const} */ (["open", "draft", "merged", "closed"]);
const STAGES = /** @type {const} */ (["ci", "unreviewed", "comments", "unapproved", "ready", "queued"]);

/** An author's name on a line is cut to this. */
const AUTHOR_MOST = 10;

/**
 * Who wrote a PR, short enough for its line: a login, or the first word of a
 * full name (Bitbucket gives those). "" when not known.
 * @param {string} author
 */
export function authorShort(author) {
  const first = author.trim().split(/\s+/)[0] ?? "";
  return first.length > AUTHOR_MOST ? `${first.slice(0, AUTHOR_MOST - 1)}…` : first;
}

/**
 * Whether a PR waits on whoever is looking. Someone else's: they are asked to
 * review it, or their comments on it are answered. Their own, while open or draft: a check is failing, it has
 * conflicts, changes were asked for, a thread is unanswered, or it is approved
 * and ready to merge. Waiting on reviewers or the merge queue is not.
 * @param {PrStatus} pr
 */
export function needsMe(pr) {
  if (pr.missing) return false;
  if (pr.review === "todo" || pr.review === "answered") return true;
  if (pr.mine !== true || (pr.state !== "open" && pr.state !== "draft")) return false;
  return pr.conflicts || pr.changes || pr.stage === "ci" || pr.stage === "comments" || pr.stage === "ready";
}

/**
 * A space's PRs in the order shown: the open ones whoever is looking wrote,
 * then the open ones they are reviewing (theirs to look at first, then the
 * ones waiting on the author), then the rest, their own first and ones they
 * approved before ones they aren't reviewing. Within each: open, draft, merged, closed; within a
 * state by stage, worst first; then the one changed last first. Ties stay in
 * the order added. A PR nothing is known about yet comes last.
 * @param {string[]} refs in the order added
 * @param {Map<string, PrStatus>} statuses
 * @returns {string[]}
 */
export function inOrder(refs, statuses) {
  /** @param {string} ref */
  const rank = (ref) => {
    const pr = statuses.get(ref);
    if (!pr || pr.missing) return [4, 0, STATES.length, 0, 0];
    const active = pr.review === "todo" || pr.review === "answered" || pr.review === "waiting";
    // A source that doesn't say whose it is sorts with their own.
    const group = pr.state === "open" ? (pr.mine !== false ? 0 : active ? 1 : 3) : pr.mine !== false ? 2 : 3;
    const review = pr.state === "open" && pr.review ? REVIEWS.indexOf(pr.review) : REVIEWS.length;
    return [group, review, STATES.indexOf(pr.state), pr.stage ? STAGES.indexOf(pr.stage) : STAGES.length, -pr.updated];
  };
  const ranks = new Map(refs.map((ref) => [ref, rank(ref)]));
  /** @param {string} a @param {string} b */
  const byRank = (a, b) => {
    const [x, y] = [ranks.get(a) ?? [], ranks.get(b) ?? []];
    return x[0] - y[0] || x[1] - y[1] || x[2] - y[2] || x[3] - y[3] || x[4] - y[4];
  };
  return [...refs].sort(byRank);
}

/**
 * The pull requests among `refs` that are over: merged or closed. One whose
 * status isn't known yet is not.
 * @param {string[]} refs @param {Map<string, PrStatus>} statuses
 */
export function finished(refs, statuses) {
  return refs.filter((ref) => ["merged", "closed"].includes(statuses.get(ref)?.state ?? ""));
}
