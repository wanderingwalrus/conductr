// @ts-check
// Space Renamer: keeps a Space's name in step with what's inside it. It has
// nothing to show: put it in a layout as a block of any size, or a hidden one.
// What it renames and why: plan.js.

import { View, div } from "gpui-kit";
import { agents, checking, hc, home, readTextFile, run, spaces } from "herdr";
import { parseOwned, plan, userSessionName } from "./plan.js";

/** localStorage: space id -> the name this mod last wrote. */
const OWNED = "space-renamer.owned";
const EVERY_MS = 1000;
/** How long a terminal's Claude process id is trusted before asking again. */
const PID_TTL_MS = 15_000;

/** @param {unknown} e */
const log = (e) => console.log(`conductr-renamer: ${e instanceof Error ? e.message : e}`);

export default class SpaceRenamer extends View {
  /** @type {Map<string, { pid: number | null, at: number }>} terminal address -> Claude's process id there */
  pids = new Map();
  /** A sync is running: the next tick waits for it. */
  busy = false;

  /** @param {unknown} _props @param {import("gpui-kit").Context} cx */
  init(_props, cx) {
    if (checking()) return;
    cx.timer.every(EVERY_MS, (cx) => this.tick(cx));
    this.tick(cx);
  }

  /** @param {import("gpui-kit").Context} cx */
  tick(cx) {
    if (this.busy) return;
    this.busy = true;
    cx.spawn(async () => {
      try {
        await this.sync();
      } catch (e) {
        log(e);
      } finally {
        this.busy = false;
      }
    });
  }

  /**
   * Claude's process id in a terminal, cached for a while; null when it can't be told.
   * @param {string} address
   */
  async pidOf(address) {
    const hit = this.pids.get(address);
    if (hit && Date.now() - hit.at < PID_TTL_MS) return hit.pid;
    /** @type {number | null} */
    let pid = null;
    try {
      const r = await hc(["get", address, "--json"]);
      const found = r.code === 0 ? JSON.parse(r.stdout)?.foreground?.pid : null;
      if (Number.isInteger(found)) pid = found;
    } catch (e) {
      log(e);
    }
    this.pids.set(address, { pid, at: Date.now() });
    return pid;
  }

  /** @param {number | null} pid */
  async sessionName(pid) {
    if (pid === null) return null;
    try {
      return userSessionName(await readTextFile(`${home()}/.claude/sessions/${pid}.json`));
    } catch {
      return null; // no session file for this process: Claude hasn't written one yet
    }
  }

  async sync() {
    // The primary agent: the first Claude in each Space (space, tab, pane order).
    /** @type {Map<string, import("herdr").AgentInfo>} */
    const firsts = new Map();
    for (const a of agents()) {
      const claude = a.app === "claude-code" || a.program?.key === "claude";
      if (claude && !firsts.has(a.space)) firsts.set(a.space, a);
    }
    /** @type {Record<string, import("./plan.js").Found>} */
    const found = {};
    for (const [space, a] of firsts) {
      found[space] = { session: await this.sessionName(await this.pidOf(a.address)), title: a.title };
    }
    const live = new Set([...firsts.values()].map((a) => a.address));
    for (const address of this.pids.keys()) if (!live.has(address)) this.pids.delete(address);

    // Read live state again after the awaits: a rename meanwhile must win.
    const before = parseOwned(localStorage.getItem(OWNED));
    const { owned, renames } = plan(spaces(), found, before);
    // The record first: a rename that landed without it would read as yours.
    if (JSON.stringify(owned) !== JSON.stringify(before)) localStorage.setItem(OWNED, JSON.stringify(owned));
    for (const r of renames) {
      run("space.rename", r);
      console.log(`conductr-renamer: ${r.id} -> "${r.name}"`);
    }
  }

  render() {
    return div().size_0();
  }
}
