// @ts-check
// Removes the worktrees the Remove worktree dialog left (lib/removals.js):
// the dialog has checked each and closed its space, and is gone. Nothing
// shows while it goes well; a worktree that couldn't be removed says why.

import { exec, notify, setShared, shared, terminals } from "herdr";
import { REMOVALS_KEY, parseRemovals } from "./lib/removals.js";
import { PS_ENV, lockIsStale } from "./lib/worktree-lock.js";

/** @typedef {import("./lib/removals.js").Removal} Removal */

/** This mod's name, as the app log shows it. */
const MOD_DIR = "conductr-side";

/** How long a closed space's programs get to stop before the worktree is left alone (ms). */
const STOP_WITHIN = 30_000;
/** How long git gets to delete a checkout (ms): a big one takes minutes. */
const REMOVE_WITHIN = 600_000;

/** @param {string} path its last folder: how the person knows the worktree */
const nameOf = (path) => path.replace(/[\\/]+$/, "").split(/[\\/]/).pop() || path;

/**
 * @param {string} cwd @param {string[]} args @param {string | null} on @param {number} [timeout]
 * @returns {Promise<string>} "" when git did it, else why not
 */
async function git(cwd, args, on, timeout) {
  const r = await exec("git", args, { cwd, on, ...(timeout === undefined ? {} : { timeout }) });
  return r.code === 0 ? "" : (r.stderr || r.stdout || "").trim() || `git ${args.slice(0, 2).join(" ")} failed.`;
}

/**
 * Removes one worktree.
 * @param {Removal} job @param {import("gpui-kit").AsyncContext} cx
 * @returns {Promise<{ title: string, body: string } | null>} what went wrong, to be shown; null when it is gone
 */
async function remove(job, cx) {
  const name = nameOf(job.top);
  const kept = { title: `Worktree ${name} wasn't removed`, body: "" };
  // Closing the space queued the kills. Wait for its programs to stop writing.
  const deadline = Date.now() + STOP_WITHIN;
  while (job.terminals.length && terminals().some((t) => t.state === "live" && job.terminals.includes(t.address))) {
    if (Date.now() >= deadline) return { ...kept, body: `Its space's terminals haven't stopped. Its folder is still at ${job.top}.` };
    await cx.sleep(100);
  }
  if (job.claude) {
    const ps = await exec("env", [...PS_ENV, "ps", "-p", String(job.claude.pid), "-o", "lstart="], { on: job.on }).catch(/** @returns {null} */ () => null);
    if (!ps || !lockIsStale(job.claude, ps)) {
      return { title: "Space closed, worktree kept", body: `Claude session pid ${job.claude.pid} still has ${job.top} locked.` };
    }
    const locked = await git(job.main, ["worktree", "unlock", job.top], job.on);
    if (locked) return { ...kept, body: locked };
  }
  const failed = await git(job.main, ["worktree", "remove", ...(job.force ? ["--force"] : []), job.top], job.on, REMOVE_WITHIN);
  return failed ? { ...kept, body: failed } : null;
}

/**
 * Takes every removal that is waiting and starts each, without waiting for
 * any: the next command, and the next removal, are answered meanwhile.
 * @param {import("gpui-kit").AsyncContext} cx
 */
export function removeWaiting(cx) {
  const jobs = parseRemovals(shared(REMOVALS_KEY));
  if (!jobs.length) return;
  setShared(REMOVALS_KEY, []);
  for (const job of jobs) {
    remove(job, cx).then(
      (wrong) => { if (wrong) notify({ ...wrong, level: "warning" }); },
      (e) => {
        const why = e instanceof Error ? e.message : String(e);
        console.log(`${MOD_DIR}: removing ${job.top} failed: ${why}`);
        notify({ title: `Worktree ${nameOf(job.top)} wasn't removed`, body: why, level: "error" });
      },
    );
  }
}
