// @ts-check
// Keyboard commands the spaces list answers (keys.json: "conductr-side.<command>").
// They live here because a mod command only reaches a mod that is on screen,
// and the spaces list always is.
//
//   archive        put the current space away
//   same-agent     a new tab here, running this tab's agent
//   new-space      a new space running the agent last picked in the New agent dialog
//   new-agent-tab  the New agent dialog, set to open in a new tab
//   remove-worktrees  sent by the Remove worktree dialog: remove the worktrees it left (removals.js)

import { focused, knownAgents, nextCommand, notify, openOverlay, panes, run, shared, spaces, terminals } from "herdr";
import { LAST_KEY, launchArgv, modelOf, parseLast } from "./lib/agent-flags.js";
import { REMOVALS_COMMAND } from "./lib/removals.js";
import { removeWaiting } from "./removals.js";

/** @typedef {import("herdr").SpaceInfo} SpaceInfo */

/** This mod's name, as the app log shows it. */
const MOD_DIR = "conductr-side";

const activeSpace = () => spaces().find((s) => s.active) ?? null;

/**
 * The agents installed on a machine. Couldn't ask: none, so the caller falls
 * back to something still useful (a shell, Claude).
 * @param {string | null} on
 */
async function installedAgents(on) {
  try {
    return (await knownAgents({ on })).filter((a) => a.installed);
  } catch {
    return [];
  }
}

/**
 * `runCommand` with a model and effort: `was`'s, else the last picked in the
 * New agent dialog.
 * @param {string[]} runCommand @param {string} key the agent's program key
 * @param {{ model?: string, effort?: string }} [was]
 */
function withModel(runCommand, key, was = {}) {
  const last = parseLast(shared(LAST_KEY));
  return launchArgv(runCommand, key, { model: was.model ?? last.model[key], effort: was.effort ?? last.effort[key] });
}

/**
 * A worktree goes through the Remove worktree dialog (it warns about
 * uncommitted work, closes the space and removes the checkout); anything else
 * is closed, after Herdr asks.
 * @param {(space: SpaceInfo) => boolean} isWorktree
 */
function archive(isWorktree) {
  const s = activeSpace();
  if (!s) return;
  if (isWorktree(s)) openOverlay({ mod: "conductr-worktree", kind: "dialog", width: 440, height: 260, props: { space: s.id, action: "remove" } });
  else run("space.close", { id: s.id });
}

/**
 * A new tab in the current tab's folder (a worktree's own), starting the agent
 * that tab runs with the model and effort it was started with; what its
 * command line doesn't say comes from the last pick in the New agent dialog.
 * A tab with no agent, or one not installed here, gets a shell there.
 */
async function sameAgent() {
  const s = activeSpace();
  if (!s) return;
  const tab = s.tabs.find((t) => t.active)?.id;
  const here = panes().filter((p) => p.tab === tab && p.terminal);
  const mine = here.find((p) => p.focused) ?? here[0];
  const agent = mine?.program.agent ? mine : here.find((p) => p.program.agent);
  const f = focused();
  const folder = (f?.tab === tab && f.cwd) || mine?.cwd || s.folder;
  /** @type {string[] | null} */
  let argv = null;
  if (agent) {
    const key = agent.program.key;
    const start = (await installedAgents(s.machine)).find((a) => a.key === key)?.run;
    if (start) argv = withModel(start, key, modelOf(terminals().find((x) => x.address === agent.terminal)?.argv));
  }
  run("tab.new", { space: s.id, folder, ...(argv ? { argv } : {}) });
}

/** A new space running the agent last picked in the New agent dialog (else Claude). */
async function newSpace() {
  const machine = activeSpace()?.machine ?? null;
  let argv = ["claude"];
  const installed = await installedAgents(machine);
  const want = parseLast(shared(LAST_KEY)).agent;
  const a = installed.find((x) => x.key === want) ?? installed.find((x) => x.key === "claude");
  if (a) argv = withModel(a.run, a.key);
  run("space.new", { argv, ...(machine ? { machine } : {}) });
}

/**
 * Answers the commands for as long as the view lives. A command that fails
 * says so and the next one still runs.
 * @param {import("gpui-kit").Context} cx
 * @param {{ isWorktree: (space: SpaceInfo) => boolean }} view what the commands ask of the spaces list
 */
export function startShortcuts(cx, { isWorktree }) {
  /** @type {Record<string, (cx: import("gpui-kit").AsyncContext) => void | Promise<void>>} */
  const commands = {
    "archive": () => archive(isWorktree),
    "same-agent": sameAgent,
    "new-space": newSpace,
    "new-agent-tab": () => { openOverlay({ mod: "conductr-new-agent", kind: "dialog", width: 720, props: { place: "tab" } }); },
    [REMOVALS_COMMAND]: removeWaiting,
  };
  cx.spawn(async (cx) => {
    // Worktrees left by a dialog that closed just as the app did.
    removeWaiting(cx);
    for (;;) {
      const name = await nextCommand();
      try {
        await commands[name]?.(cx);
      } catch (e) {
        const why = e instanceof Error ? e.message : String(e);
        console.log(`${MOD_DIR}: ${name} failed: ${why}`);
        notify({ title: `Couldn't run ${name}`, body: why, level: "error" });
      }
    }
  });
}
