// @ts-check
// Claude Resume: after a reboot, starts each Claude session again in the pane
// it was in, when herdr-core doesn't (claude-hook.sh asks the core to; see
// plan.js). Herdr gives those panes back as plain shells. It has nothing to
// show: put it in a layout as a block of size 0. What it does and why: plan.js.

import { View, div } from "gpui-kit";
import { checking, exec, hc, home, notify, readTextFile, terminals } from "herdr";
import { LABEL, MARK, carryFlags, claudeDir, parseSessionFile, plan, resumeCommand } from "./plan.js";

const MOD_DIR = "conductr-resume";
const EVERY_MS = 5000;
/** How long a terminal's Claude process id is trusted before asking again. */
const PID_TTL_MS = 15_000;

/** @param {unknown} e */
const log = (e) => console.log(`${MOD_DIR}: ${e instanceof Error ? e.message : e}`);

/** @param {unknown} text */
function parseJson(text) {
  try {
    return /** @type {unknown} */ (JSON.parse(String(text)));
  } catch {
    return null; // not JSON: the caller treats it as no answer
  }
}

export default class ClaudeResume extends View {
  /** @type {Map<string, { pid: number | null, argv: unknown, at: number }>} terminal address -> Claude's process id and command line there */
  procs = new Map();
  /** A sync is running: the next tick waits for it. */
  busy = false;
  /** @type {string | null} the folder Claude keeps its files in, once asked for */
  claude = null;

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

  /** When the running herdr-core started (unix seconds) and how long it has been up (seconds), or null when it can't be told. */
  async coreStart() {
    const r = await hc(["server", "status", "--json"]);
    const status = r.code === 0 ? parseJson(r.stdout) : null;
    const up = status && typeof status === "object" ? /** @type {Record<string, unknown>} */ (status).uptime_ms : null;
    return typeof up === "number" && up >= 0 ? { start: (Date.now() - up) / 1000, up: up / 1000 } : null;
  }

  /** Claude's own folder: `CLAUDE_CONFIG_DIR` from the person's environment, as claude-hook.sh reads it. */
  async claudeDir() {
    if (this.claude !== null) return this.claude;
    let said = "";
    try {
      const r = await exec("sh", ["-c", 'printf %s "${CLAUDE_CONFIG_DIR:-}"']);
      if (r.code === 0) said = r.stdout;
    } catch (e) {
      log(e); // no sh: the usual folder it is
    }
    return (this.claude = claudeDir(said, home()));
  }

  /**
   * Claude's process id (null when it can't be told) and command line in a
   * terminal, cached for a while.
   * @param {string} address
   */
  async procOf(address) {
    const hit = this.procs.get(address);
    if (hit && Date.now() - hit.at < PID_TTL_MS) return hit;
    /** @type {number | null} */
    let pid = null;
    /** @type {unknown} */
    let argv = null;
    try {
      const r = await hc(["get", address, "--json"]);
      const t = r.code === 0 ? parseJson(r.stdout) : null;
      const fg = t && typeof t === "object" ? /** @type {Record<string, unknown>} */ (t).foreground : null;
      if (fg && typeof fg === "object") {
        const found = /** @type {Record<string, unknown>} */ (fg).pid;
        if (typeof found === "number" && Number.isInteger(found)) pid = found;
        argv = /** @type {Record<string, unknown>} */ (fg).argv;
      }
    } catch (e) {
      log(e);
    }
    const proc = { pid, argv, at: Date.now() };
    this.procs.set(address, proc);
    return proc;
  }

  /** @param {string} address */
  async sessionOf(address) {
    const { pid, argv } = await this.procOf(address);
    if (pid === null) return null;
    const s = parseSessionFile(await readTextFile(`${await this.claudeDir()}/sessions/${pid}.json`));
    return s && { ...s, flags: carryFlags(argv) };
  }

  async sync() {
    const core = await this.coreStart();
    if (core === null) return;

    // Other machines' terminals (`machine/t7`) have their own core: left alone.
    const local = terminals().filter((t) => typeof t.address === "string" && !t.address.includes("/"));
    /** @type {Map<string, import("./plan.js").Session>} */
    const sessions = new Map();
    for (const t of local) {
      if (t.program?.key !== "claude") continue;
      const s = await this.sessionOf(t.address);
      if (s) sessions.set(t.address, s);
    }
    const live = new Set(local.map((t) => t.address));
    for (const address of this.procs.keys()) if (!live.has(address)) this.procs.delete(address);

    // Read live state again after the awaits: a program may have started or ended.
    /** @type {import("./plan.js").Term[]} */
    const terms = terminals()
      .filter((t) => live.has(t.address))
      .map((t) => {
        const labels = t.labels && typeof t.labels === "object" ? t.labels : {};
        const label = labels[LABEL];
        const mark = labels[MARK];
        return {
          address: t.address,
          running: t.program?.key === "claude" ? "claude" : t.program?.shell === true ? "shell" : "other",
          label: typeof label === "string" ? label : null,
          mark: typeof mark === "string" ? mark : null,
        };
      });
    const todo = plan(terms, sessions, core.start, core.up);

    for (const { address, value } of todo.label) await this.setLabel(address, value);
    let resumed = 0;
    for (const r of todo.resume) {
      const sent = await hc(["send", r.address, resumeCommand(r)]);
      if (sent.code === 0) resumed++;
      else log(`resume in ${r.address} failed: ${sent.stderr.trim()}`);
    }
    for (const address of todo.clear) {
      await this.setLabel(address, "");
      await this.setLabel(address, "", MARK);
    }
    if (todo.resume.length) {
      console.log(`${MOD_DIR}: resumed ${resumed} of ${todo.resume.length}`);
      notify(
        resumed === todo.resume.length
          ? { title: `Resumed ${resumed} Claude session${resumed === 1 ? "" : "s"}`, level: "success" }
          : { title: `Resumed ${resumed} of ${todo.resume.length} Claude sessions`, body: "See the log for the rest.", level: "warning" },
      );
    }
  }

  /** @param {string} address @param {string} value "" removes the label @param {string} [key] */
  async setLabel(address, value, key = LABEL) {
    const r = await hc(["label", address, `${key}=${value}`]);
    if (r.code !== 0) log(`label ${address}: ${r.stderr.trim()}`);
  }

  render() {
    return div().size_0();
  }
}
