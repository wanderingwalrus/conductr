// @ts-check
// Pull request links in the first message, and whether the folder the agent
// starts in is a checkout of the repo they name. Pure.
//
// A repo is named the same way whether it comes from a link or a git remote:
// "host/path", lower case ("github.com/acme/app"). Nothing here is tied to one
// host: any link ending /pull/1, /pull-requests/1, /pullrequest/1 or
// /merge_requests/1 counts.

import { checkoutOf } from "./folders.js";

/**
 * @typedef {object} Checkout a folder that was looked at
 * @property {string | null} asked the folder as it was asked about; null for one found beside it
 * @property {string} home its repo's main checkout, else the folder itself
 * @property {string[]} repos the repos its remotes name; none when it isn't a repo or has no remote
 */
/**
 * @typedef {object} Mismatch
 * @property {string} repo the repo the link names
 * @property {string | null} folder a known checkout of it, if any
 */

/**
 * sh script: for each folder given, what it is a checkout of, then the same
 * for the folders beside its main checkout (inside it, when it is no repo).
 * Prints "A <folder>", "R <git common dir> <top level>", "U <remote url>" and
 * "S" (the asked folder is done) lines, tab separated; parseCheckouts reads them.
 */
export const LOOK = `
seen=
look() {
  c=$(git -C "$1" rev-parse --path-format=absolute --git-common-dir 2>/dev/null) || return 1
  t=$(git -C "$1" rev-parse --show-toplevel 2>/dev/null)
  printf 'R\\t%s\\t%s\\n' "$c" "$t"
  git -C "$1" config --get-regexp '^remote\\..*\\.url$' 2>/dev/null | while read -r k u; do printf 'U\\t%s\\n' "$u"; done
  return 0
}
for p in "$@"; do
  printf 'A\\t%s\\n' "$p"
  if look "$p"; then par=$(dirname "\${c%/.git}"); else par=$p; fi
  printf 'S\\n'
  case "$seen" in *"|$par|"*) continue ;; esac
  seen="$seen|$par|"
  for d in "$par"/*/; do
    if [ -d "$d" ]; then look "$d"; fi
  done
done
exit 0
`;

/**
 * "host/path" from a host and a path, however the host spells them.
 * @param {string} host @param {string} path
 */
function named(host, path) {
  let h = host.toLowerCase().replace(/^www\./, "").replace(/:\d+$/, "");
  let p = path.toLowerCase().replace(/^\/+|\/+$/g, "").replace(/\.git$/, "");
  // Azure DevOps over ssh: ssh.dev.azure.com:v3/org/project/repo.
  if (h === "ssh.dev.azure.com") {
    h = "dev.azure.com";
    p = p.replace(/^v3\/([^/]+)\/([^/]+)\/([^/]+)$/, "$1/$2/_git/$3");
  }
  // Bitbucket Server: links say projects/KEY/repos/name, clone urls scm/key/name.
  p = p.replace(/^projects\/([^/]+)\/repos\/([^/]+)$/, "$1/$2").replace(/^scm\/([^/]+\/[^/]+)$/, "$1");
  return h && p ? `${h}/${p}` : null;
}

/**
 * The repo a git remote url names, or null when it names none (a local path).
 * @param {string} url
 */
export function repoOf(url) {
  const u = url.trim();
  const full = /^[a-z][a-z0-9+.-]*:\/\/(?:[^@/]+@)?([^/]+)\/(.+)$/i.exec(u);
  if (full) return named(full[1], full[2]);
  // scp style: git@host:path
  const scp = /^(?:[^@/\s]+@)?([^:/\s]+):(?!\/)(.+)$/.exec(u);
  return scp ? named(scp[1], scp[2]) : null;
}

/**
 * The repos the pull request links in `text` name, each once, in order.
 * @param {string} text
 * @returns {string[]}
 */
export function prLinks(text) {
  const link = /https?:\/\/(?:[^@/\s]+@)?([^/\s]+)\/([^\s?#]+?)\/(?:-\/)?(?:pull|pull-requests|pullrequest|merge_requests)\/\d+/gi;
  /** @type {string[]} */
  const repos = [];
  for (const m of text.matchAll(link)) {
    const repo = named(m[1], m[2]);
    if (repo && !repos.includes(repo)) repos.push(repo);
  }
  return repos;
}

/**
 * A repo without its host: "acme/app".
 * @param {string} repo
 */
export const shortName = (repo) => repo.slice(repo.indexOf("/") + 1);

/**
 * The checkouts LOOK printed. Anything it didn't print is skipped.
 * @param {string} stdout
 * @returns {Checkout[]}
 */
export function parseCheckouts(stdout) {
  /** @type {Checkout[]} */
  const out = [];
  /** @type {string | null} the asked folder whose own answer comes next */
  let asked = null;
  for (const line of stdout.split("\n")) {
    const [kind, a = "", b = ""] = line.split("\t");
    if (kind === "A" && a) asked = a;
    else if (kind === "R" && a) {
      out.push({ asked, home: checkoutOf(a) ?? (b || asked || a), repos: [] });
      asked = null;
    } else if (kind === "U" && out.length) {
      const repo = repoOf(a);
      const last = out[out.length - 1];
      if (repo && !last.repos.includes(repo)) last.repos.push(repo);
    } else if (kind === "S") {
      // Still waiting: the asked folder is no repo.
      if (asked) out.push({ asked, home: asked, repos: [] });
      asked = null;
    }
  }
  return out;
}

/**
 * What is wrong with starting in `folder` when the message links to `links`:
 * null when one of them is this folder's repo, when the folder hasn't been
 * looked at yet, or when nothing is known either way (no remotes here and no
 * checkout of the linked repo found).
 * @param {string[]} links prLinks()
 * @param {string} folder
 * @param {Checkout[]} checkouts
 * @returns {Mismatch | null}
 */
export function mismatch(links, folder, checkouts) {
  const mine = checkouts.find((c) => c.asked === folder);
  if (!links.length || !mine) return null;
  if (links.some((l) => mine.repos.includes(l))) return null;
  // A folder asked about (one already in use) before one only found beside it.
  const others = [...checkouts.filter((c) => c.asked !== null), ...checkouts.filter((c) => c.asked === null)]
    .filter((c) => c.home !== mine.home);
  for (const repo of links) {
    const other = others.find((c) => c.repos.includes(repo));
    if (other) return { repo, folder: other.home };
  }
  return mine.repos.length ? { repo: links[0], folder: null } : null;
}
