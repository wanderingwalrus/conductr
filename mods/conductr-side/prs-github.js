// @ts-check
// What GitHub says about one pull request, asked through `gh` and read into
// the row prs-model.js understands. Pure: prs.js runs the command.

/** @typedef {import("./prs-model.js").Row} Row */

/** Everything a line needs about one PR, in one request. */
export const GH_QUERY = `
query($owner:String!,$name:String!,$number:Int!){
  viewer{login}
  repository(owner:$owner,name:$name){
    pullRequest(number:$number){
      title state isDraft reviewDecision mergeable updatedAt author{login}
      mergeQueueEntry{state}
      comments(first:100){nodes{author{login __typename}}}
      reviewThreads(first:100){nodes{isResolved comments(first:50){nodes{author{login __typename}}}}}
      reviewRequests(first:30){nodes{requestedReviewer{
        __typename
        ... on User{login}
        ... on Team{name}
        ... on Bot{login}
        ... on Mannequin{login}
      }}}
      latestReviews(first:50){nodes{author{login __typename} state}}
      commits(last:1){nodes{commit{statusCheckRollup{contexts(first:100){nodes{
        __typename
        ... on CheckRun{name status conclusion}
        ... on StatusContext{context state}
      }}}}}}
    }
  }
}`;

/**
 * Prints GH_QUERY's answer for one PR: `sh -c GH_ASK sh <query> <owner> <name>
 * <number>`. When the account `gh` has active can't see the repo, each other
 * signed-in account is tried: a work repo and a personal one often sit under
 * different accounts. Exits 127 without `gh`, 1 when no account could read it.
 */
export const GH_ASK = `
command -v gh >/dev/null 2>&1 || exit 127
ask() {
  token="$1"; shift
  if [ -n "$token" ]; then
    GH_TOKEN="$token" GH_HOST=github.com gh api graphql -f query="$1" -f owner="$2" -f name="$3" -F number="$4" 2>/dev/null
  else
    GH_HOST=github.com gh api graphql -f query="$1" -f owner="$2" -f name="$3" -F number="$4" 2>/dev/null
  fi
}
out=$(ask "" "$@") && { printf '%s\\n' "$out"; exit 0; }
for account in $(gh auth status -h github.com 2>&1 | sed -n 's/.*account \\([^ ]*\\).*/\\1/p'); do
  token=$(gh auth token -h github.com -u "$account" 2>/dev/null) || continue
  [ -n "$token" ] || continue
  out=$(ask "$token" "$@") && { printf '%s\\n' "$out"; exit 0; }
done
exit 1
`;

/**
 * Prints the URL of the pull request for the branch checked out in the
 * current folder: `sh -c GH_FIND`. As GH_ASK, each signed-in account is tried.
 * Exits 127 without `gh`, 1 when there is none that `gh` can see (or the
 * repository isn't on GitHub).
 */
export const GH_FIND = `
command -v gh >/dev/null 2>&1 || exit 127
out=$(gh pr view --json url -q .url 2>/dev/null) && [ -n "$out" ] && { printf '%s\\n' "$out"; exit 0; }
for account in $(gh auth status -h github.com 2>&1 | sed -n 's/.*account \\([^ ]*\\).*/\\1/p'); do
  token=$(gh auth token -h github.com -u "$account" 2>/dev/null) || continue
  [ -n "$token" ] || continue
  out=$(GH_TOKEN="$token" gh pr view --json url -q .url 2>/dev/null) && [ -n "$out" ] && { printf '%s\\n' "$out"; exit 0; }
done
exit 1
`;

const GITHUB = /^https:\/\/github\.com\/([^/]+)\/([^/]+)\/pull\/(\d+)$/;

/**
 * A GitHub ref's parts, or null for any other ref (Bitbucket's).
 * @param {string} ref a stored ref (prs-model.js parseRef's form)
 * @returns {{ owner: string, name: string, number: number } | null}
 */
export function githubRef(ref) {
  const m = GITHUB.exec(ref);
  return m ? { owner: m[1], name: m[2], number: Number(m[3]) } : null;
}

/** @param {string} ref @returns {Row} the row for a PR nothing could be read about */
export const notFound = (ref) => ({ url: ref, found: false });

/** @param {unknown} v @returns {Record<string, unknown>} */
const rec = (v) => (typeof v === "object" && v !== null && !Array.isArray(v) ? /** @type {Record<string, unknown>} */ (v) : {});
/** @param {unknown} v a GraphQL connection @returns {Record<string, unknown>[]} its nodes */
const nodes = (v) => {
  const list = rec(v).nodes;
  return Array.isArray(list) ? list.map(rec) : [];
};
/** @param {unknown} author @returns {string} "ghost" for a deleted account, as GitHub shows it */
const login = (author) => {
  const name = rec(author).login;
  return typeof name === "string" && name ? name : "ghost";
};

/** @type {Record<string, string>} */
const REVIEWS = { APPROVED: "approved", CHANGES_REQUESTED: "changes_requested", COMMENTED: "commented" };

/**
 * Where someone stands as a reviewer of a PR they didn't write. "todo": asked,
 * and nothing said yet. "waiting": the author owes an answer on a thread of
 * theirs. "answered": they have reviewed or commented, nothing of theirs
 * waits, and they haven't approved (or they are asked again). "approved".
 * "none": not asked, and nothing said.
 * @param {object} my
 * @param {boolean} my.requested  a review request for them is open
 * @param {string | null} my.latest  their latest review ("approved", "changes_requested", "commented"), null: none
 * @param {number} my.waiting  open threads they started that the author hasn't spoken last in
 * @param {boolean} my.spoke  they have reviewed, or started a thread
 * @returns {"todo" | "waiting" | "answered" | "approved" | "none"}
 */
export function myReviewOf({ requested, latest, waiting, spoke }) {
  // Asked again after a review: the author wants another look, whatever was said before.
  if (requested) return spoke ? "answered" : "todo";
  if (latest === "approved") return "approved";
  if (waiting > 0) return "waiting";
  return spoke ? "answered" : "none";
}

/**
 * The row for one PR from GH_QUERY's answer, or notFound for anything else.
 * @param {string} ref @param {unknown} stdout
 * @returns {Row}
 */
export function githubRow(ref, stdout) {
  /** @type {unknown} */
  let body = null;
  try {
    body = JSON.parse(String(stdout));
  } catch {
    // Not JSON (gh failed after all): nothing is known.
  }
  const data = rec(rec(body).data);
  const pr = rec(rec(data.repository).pullRequest);
  if (typeof pr.state !== "string") return notFound(ref);
  const author = login(pr.author);
  // The account that asked: null when the answer doesn't say.
  const me = typeof rec(data.viewer).login === "string" ? String(rec(data.viewer).login) : null;

  const threads = nodes(pr.reviewThreads);
  const speakers = (/** @type {Record<string, unknown>} */ thread) => nodes(thread.comments).map((c) => login(c.author));
  // Open threads someone else started and the author hasn't spoken last in.
  const unanswered = threads.filter((t) => t.isResolved !== true).map(speakers)
    .filter((who) => who.length && who[0] !== author && who[who.length - 1] !== author).length;

  /** @type {Record<string, string>} */
  const reviewers = {};
  const reviews = nodes(pr.latestReviews).filter((r) => typeof r.state === "string" && r.state in REVIEWS);
  for (const r of reviews) if (login(r.author) !== author) reviewers[login(r.author)] = REVIEWS[String(r.state)];
  for (const r of nodes(pr.reviewRequests)) {
    const who = rec(r.requestedReviewer);
    const name = typeof who.login === "string" ? who.login : typeof who.name === "string" ? who.name : "";
    if (name) reviewers[name] = "requested";
  }

  // The asker as a reviewer: their own review, and the threads they started.
  const mine = reviews.find((r) => login(r.author) === me);
  const latest = mine ? REVIEWS[String(mine.state)] : null;
  const started = threads.filter((t) => speakers(t)[0] === me);
  const myThreads = started.filter((t) => t.isResolved !== true && speakers(t).at(-1) !== author).length;
  const requested = me !== null && reviewers[me] === "requested";
  const myReview = myReviewOf({ requested, latest, waiting: myThreads, spoke: latest !== null || started.length > 0 });

  // A person other than the author, not a bot, has reviewed or said something.
  const people = [...reviews, ...nodes(pr.comments), ...threads.flatMap((t) => nodes(t.comments))].map((x) => rec(x.author));
  const reviewed = people.some((a) => typeof a.login === "string" && a.__typename !== "Bot" && a.login !== author);

  let passed = 0;
  let pending = 0;
  /** @type {string[]} */
  const failed = [];
  const rollup = rec(rec(nodes(pr.commits)[0]?.commit).statusCheckRollup);
  for (const c of nodes(rollup.contexts)) {
    if (c.__typename === "CheckRun") {
      if (c.status !== "COMPLETED") pending++;
      else if (c.conclusion === "SUCCESS" || c.conclusion === "NEUTRAL" || c.conclusion === "SKIPPED") passed++;
      else failed.push(String(c.name ?? "check"));
    } else if (c.state === "SUCCESS") passed++;
    else if (c.state === "PENDING" || c.state === "EXPECTED") pending++;
    else failed.push(String(c.context ?? "status"));
  }

  return {
    url: ref,
    found: true,
    title: typeof pr.title === "string" ? pr.title : "",
    state: pr.state === "OPEN" && pr.isDraft === true ? "DRAFT" : pr.state,
    conflicts: pr.mergeable === "CONFLICTING",
    updated: typeof pr.updatedAt === "string" ? pr.updatedAt : "",
    decision: typeof pr.reviewDecision === "string" ? pr.reviewDecision : null,
    passed, failed, pending, reviewers, unanswered,
    approvals: Object.values(reviewers).filter((state) => state === "approved").length,
    reviewed,
    queued: rec(pr.mergeQueueEntry).state !== undefined,
    author,
    ...(me ? { mine: author === me, reviewing: requested } : {}),
    ...(me && author !== me ? { myReview, myThreads } : {}),
  };
}
