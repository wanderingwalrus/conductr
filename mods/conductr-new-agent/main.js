// @ts-check
// New agent: a dialog with a text area for the first message, and a choice of
// agent, model and effort. Cmd-enter (or Start) opens it in a new tab or a
// new space; esc closes. props: { place?: "tab" } opens it set to a new tab.
//
// Agents are the installed ones Herdr knows (knownAgents). What each offers:
// catalog.js. What is chosen from that: choice.js. The folder names and the
// recent folders: folders.js. Pull request links in the message, and whether
// the folder is a checkout of their repo: links.js. Each agent wears its own
// icon, and each folder the tile of the space open there (lib/space-tile.js).
// Copying the focused tab's conversation into the new agent: carry.js.

import { View, div, image, svg } from "gpui-kit";
import { v_flex, h_flex, TextareaState, Textarea, InputState, Input } from "gpui-base";
import { run, props, closeOverlay, shared, setShared, theme, spaces, panes, focused, knownAgents, pickFolder, exec, hc, home, readTextFile, notify, checking, window } from "herdr";
import { DEFAULT, LAST_KEY, agentKind, flagsFor, launchArgv, modelOf, parseLast, withTask } from "./lib/agent-flags.js";
import { CARRY_KEY, CODEX_THREADS, DROP, HELD, STOP, clock, copyBlocked, forkArgv, fullBlocked, handoffArgv, heldName, nameOf, parseCarry, parseCodexThreads, parseForeground, sourceKind, withHandoff } from "./carry.js";
import { parseClaudeSession } from "./lib/claude-session.js";
import { catalogFor } from "./catalog.js";
import { chosenEffort, chosenModel, effortsOn, parseJson } from "./choice.js";
import { checkoutOf, labels, lastPart, parseRecent, remembered, tilde } from "./folders.js";
import { LOOK, mismatch, parseCheckouts, prLinks, shortName } from "./links.js";
import { COLORS_KEY, DIRS_KEY, ICONS_KEY, avatarText, dirLabel, placeOf, spaceAt, stringMap, tileFill } from "./lib/space-tile.js";

/** @typedef {Record<string, `#${string}`>} Theme theme() as the color it is */
/** @typedef {import("gpui-kit").Context} Context */
/** @typedef {import("./choice.js").Catalog} Catalog */
/** @typedef {Awaited<ReturnType<typeof knownAgents>>[number]} Agent */
/** @typedef {import("./links.js").Checkout} Checkout */
/** @typedef {import("gpui-kit").Element} Element */
/** @typedef {import("./carry.js").Source} Source */
/** @typedef {import("./carry.js").Mode} Mode */

const MOD = "conductr-new-agent";

/** Herdr's own icon set. */
const ICON_DIR = "mods/workspace-chrome";

/** localStorage: the last homes started in, newest first. */
const RECENT = "new-agent.recent";

// Agents whose model and effort are always picked (no "default" chip). Until
// one is picked, the agent's own configured default is, else its first model
// and that model's own default effort.
const EXPLICIT = new Set(["claude", "codex"]);

// Herdr's own folder picker, opened at `dir`. pickFolder can't be told where
// to start, but macOS opens it at the folder it remembers for the app
// (NSNavLastRootDirectory in Herdr's defaults), so that is set first. Instant,
// unlike AppleScript's chooser (its `activate` alone takes 2s). null: cancelled.
/** @param {string} dir */
async function chooseFolder(dir) {
  if (window()?.platform === "macos") {
    try {
      await exec("/usr/bin/defaults", ["write", "dev.herdr.app", "NSNavLastRootDirectory", dir], { timeout: 5000 });
    } catch {
      // Best effort: without it the picker only opens somewhere else.
    }
  }
  return pickFolder({ prompt: "Start here" });
}

/**
 * The main checkout of the repo `dir` is in (a worktree's own repo), else `dir`.
 * @param {string} dir @param {string | null} on the machine `dir` is on
 */
async function repoRoot(dir, on) {
  try {
    const r = await exec("git", ["rev-parse", "--path-format=absolute", "--git-common-dir"], { cwd: dir, on, timeout: 5000 });
    return (r.code === 0 && checkoutOf(r.stdout)) || dir;
  } catch {
    return dir; // git isn't there, or the machine is away: the folder itself will do
  }
}

/** How long a hidden fork may take to write its handoff. */
const HANDOFF_MS = 300_000;
/** After this long, the wait says long conversations take a while. */
const SLOW_MS = 60_000;

/**
 * The conversation in terminal `address`, running the agent `key`, or why
 * there is none to copy.
 * @param {string} address @param {string} key
 * @returns {Promise<Source | string>}
 */
async function sourceOf(address, key) {
  const kind = sourceKind(key);
  if (!kind) return "This tab isn't running Claude or Codex.";
  const r = await hc(["get", address, "--json"]);
  const fg = r.code === 0 ? parseForeground(r.stdout) : null;
  if (!fg) return "Couldn't tell which process this tab runs.";
  if (kind === "claude") {
    const s = parseClaudeSession(await readTextFile(`${home()}/.claude/sessions/${fg.pid}.json`));
    return s ? { kind, key, id: s.session, argv: fg.argv, cwd: s.cwd } : "Couldn't tell which conversation this tab holds.";
  }
  const id = parseCodexThreads((await exec("sh", ["-c", CODEX_THREADS, "sh", String(fg.pid)], { timeout: 10000 })).stdout);
  return id ? { kind, key, id, argv: fg.argv } : "Couldn't tell which conversation this tab holds.";
}

const recentHomes = () => parseRecent(localStorage.getItem(RECENT));
/** @param {string[]} list */
const storeRecent = (list) => localStorage.setItem(RECENT, JSON.stringify(list));

export default class NewAgent extends View {
  /** The agent, and each agent's model and effort, as last picked. Shared, so conductr-spaces' shortcuts start the same. */
  last = parseLast(null);
  /** @type {"tab" | "space"} where it opens */
  place = "space";
  /** @type {Agent[]} the installed agents */
  agents = [];
  /** The installed agents couldn't be listed. */
  failed = false;
  /** @type {Record<string, Catalog>} agent key -> what it offers, once looked up */
  catalog = {};
  /** @type {Set<string>} agent keys being looked up */
  loading = new Set();
  /** What the model filter says, lower case. */
  filter = "";
  /** @type {string | null} the machine the shown space is on; null: this computer */
  machine = null;
  /** The folder a tab starts in: the focused terminal's (a worktree stays that worktree). */
  here = "";
  /** @type {string | null} the folder a space starts in: the main checkout of `here`'s repo, once looked up */
  root = null;
  /** @type {string | null} a folder picked by hand: wins over both until "Open in" changes */
  custom = null;
  /** @type {Record<string, string>} folder -> its home: the main checkout of its repo, else itself */
  homes = {};
  /** @type {string[]} the homes last started in (this computer only) */
  recent = [];
  /** The recent folders list is open. */
  menu = false;
  /** @type {Checkout[]} the folders looked at so far, once the message links to a pull request */
  checkouts = [];
  /** @type {Set<string>} the folders already asked about */
  asked = new Set();
  /** Folders are being looked at. */
  looking = false;
  /** Start was pressed while looking: it starts once that is done, unless there is a warning. */
  waiting = false;
  /** @type {string | null} the warning (repo and folder) Start has already been held back for once */
  passed = null;
  /** @type {Source | null} the conversation in the tab the dialog opened from, once found */
  source = null;
  /** Why there is no source to copy, while there is none. */
  missing = "Looking at this tab…";
  /** The tab's conversation is still being looked up: a Start that copies waits for it. */
  finding = false;
  /** The copy choice: whether to copy, and how. Remembered on this computer. */
  carry = parseCarry(null);
  /** The copy mode list is open. */
  modes = false;
  /** A handoff is being written: Start waits for it. */
  handing = false;
  /** When the handoff started, in ms since the epoch: the wait shows how long it has been. */
  handingSince = 0;
  /** @type {import("gpui-kit").Task | null} the task waiting for the handoff, cancelled by Cancel */
  handoffTask = null;
  /** @type {string | null} the name the hidden fork's process id is filed under while it writes (carry.js HELD) */
  held = null;
  /** @type {import("gpui-kit").Task | null} redraws the wait's clock each second */
  ticker = null;
  /** The dialog closed while the handoff was being written: don't start. */
  closed = false;

  /** @param {unknown} _props @param {Context} cx */
  init(_props, cx) {
    // The pick used to be kept in localStorage; shared state has it now.
    this.last = parseLast(shared(LAST_KEY) ?? parseJson(localStorage.getItem(LAST_KEY)));
    this.place = props()?.place === "tab" ? "tab" : "space";
    const space = spaces().find((s) => s.active);
    const tab = space?.tabs.find((c) => c.active)?.id;
    this.machine = space?.machine ?? null;
    this.here = focused()?.cwd || panes().find((p) => p.tab === tab && p.cwd)?.cwd || space?.folder || home();
    this.recent = this.machine ? [] : recentHomes();
    this.carry = parseCarry(localStorage.getItem(CARRY_KEY));
    const from = focused()?.terminal ?? panes().find((p) => p.tab === tab && p.focused)?.terminal ?? null;
    const fromKey = panes().find((p) => p.terminal === from)?.program.key ?? "";
    this.text = TextareaState.new({ placeholder: "What should it do? (optional)", rows: 6 });
    // The textarea puts in shift-enter's new line itself and still sends submit: ignore that one.
    this.text.on("submit", (e, cx) => { if (!e?.shift) this.start(cx); });
    this.text.on("change", (_e, cx) => { this.check(cx); cx.notify(); });
    this.find = InputState.new({ placeholder: "filter models" });
    this.find.on("change", (_e, cx) => { this.filter = this.find.value().toLowerCase(); cx.notify(); });
    this.find.on("submit", (_e, cx) => this.start(cx));
    this.handle = cx.focus_handle();
    this.text.focus();
    // The dialog takes the keyboard as it opens: take it back once it has.
    cx.timer.after(300, () => this.text.focus());
    if (checking()) return;
    if (from && !this.machine) {
      this.finding = true;
      cx.spawn(async (cx) => {
        try {
          const found = await sourceOf(from, fromKey);
          if (typeof found === "string") this.missing = found;
          else this.source = found;
        } catch (e) {
          console.log(`${MOD}: couldn't look up this tab's conversation: ${e instanceof Error ? e.message : e}`);
          this.missing = "Couldn't look up this tab's conversation.";
        }
        this.finding = false;
        const go = this.waiting;
        this.waiting = false;
        cx.notify();
        if (go) this.start(cx);
      });
    } else if (!from) this.missing = "No tab is focused.";
    cx.spawn(async (cx) => {
      this.root = await repoRoot(this.here, this.machine);
      this.homes[this.here] = this.homes[this.root] = this.root;
      cx.notify();
    });
    cx.spawn(async (cx) => {
      try {
        this.agents = (await knownAgents({ on: this.machine })).filter((a) => a.installed);
      } catch (e) {
        console.log(`${MOD}: couldn't list the installed agents: ${e instanceof Error ? e.message : e}`);
        this.failed = true;
      }
      if (!this.agents.some((a) => a.key === this.last.agent)) this.last.agent = this.agents[0]?.key ?? null;
      cx.notify();
      await this.load(cx);
    });
  }

  /**
   * Looks up what the picked agent offers, once. Call from a task (cx.spawn):
   * only a task's cx can still redraw after the wait.
   * @param {Context} cx
   */
  async load(cx) {
    const key = this.last.agent;
    if (!key || this.catalog[key] || this.loading.has(key)) return;
    this.loading.add(key);
    try {
      this.catalog[key] = await catalogFor(key);
    } finally {
      this.loading.delete(key);
    }
    cx.notify();
  }

  agent() { return this.agents.find((a) => a.key === this.last.agent) ?? null; }
  explicit() { return EXPLICIT.has(agentKind(this.last.agent ?? "")); }
  folder() { return this.custom ?? (this.place === "space" ? (this.root ?? this.here) : this.here); }
  model() { return chosenModel(this.explicit(), this.last.model[this.last.agent], this.catalog[this.last.agent]); }
  efforts() { return effortsOn(this.catalog[this.last.agent], this.model(), Boolean(flagsFor(this.last.agent ?? "").effort)); }
  effort() { return chosenEffort(this.explicit(), this.last.effort[this.last.agent], this.catalog[this.last.agent], this.model(), this.efforts()); }

  save() {
    setShared(LAST_KEY, this.last);
  }

  /** Why copying can't be done, or null. */
  copyBlocked() { return copyBlocked({ source: this.source, missing: this.missing, remote: Boolean(this.machine) }); }
  /** Why a full copy can't go to the picked agent, or null. */
  fullBlocked() { const a = this.agent(); return a ? fullBlocked(this.source, a.key, a.name) : null; }
  /** How it copies: full only while full can be done. @returns {Mode} */
  mode() { return this.carry.mode === "full" && !this.fullBlocked() ? "full" : "compacted"; }
  /** It copies, as far as can be done. Only into a new tab: a new space is somewhere else to start. */
  copying() { return this.place === "tab" && this.carry.on && !this.copyBlocked(); }

  /** @param {Partial<{ on: boolean, mode: Mode }>} change @param {Context} cx */
  pickCarry(change, cx) {
    this.carry = { ...this.carry, ...change };
    localStorage.setItem(CARRY_KEY, JSON.stringify(this.carry));
    this.modes = false;
    this.text.focus();
    cx.notify();
  }

  /**
   * Once the message links to a pull request: looks at the folder it starts
   * in, the recent ones and the open spaces' (and the folders beside each),
   * so warning() can tell whether this folder is that repo and where it is.
   * @param {Context} cx
   */
  check(cx) {
    if (this.looking || !prLinks(this.text.value()).length) return;
    const open = spaces().filter((s) => (s.machine ?? null) === this.machine).map((s) => s.folder);
    const dirs = [...new Set([this.folder(), ...this.recent, ...open])].filter((d) => d && !this.asked.has(d));
    if (!dirs.length) return;
    this.looking = true;
    for (const d of dirs) this.asked.add(d);
    cx.spawn(async (cx) => {
      try {
        const r = await exec("sh", ["-c", LOOK, "sh", ...dirs], { on: this.machine, timeout: 15000 });
        this.checkouts.push(...parseCheckouts(r.stdout));
      } catch (e) {
        // No sh or git, or the machine is away: it starts without the check.
        console.log(`${MOD}: couldn't look up the folders' repos: ${e instanceof Error ? e.message : e}`);
      }
      this.looking = false;
      const go = this.waiting;
      this.waiting = false;
      cx.notify();
      // The folder may have changed meanwhile.
      this.check(cx);
      if (go) this.start(cx);
    });
  }

  /** The message links to a pull request of a repo this folder isn't a checkout of. */
  warning() {
    return mismatch(prLinks(this.text.value()), this.folder(), this.checkouts);
  }

  /** After a pick: remember it, and the keyboard goes back to the message. @param {Context} cx */
  picked(cx) {
    this.save();
    this.text.focus();
    cx.notify();
  }

  /** @param {string} key @param {Context} cx */
  pickAgent(key, cx) {
    this.last.agent = key;
    this.filter = "";
    this.find.set_value("");
    cx.spawn((cx) => this.load(cx));
    this.picked(cx);
  }

  /** @param {string} model @param {Context} cx */
  pickModel(model, cx) {
    this.last.model[this.last.agent] = model;
    // An effort the new model doesn't take goes back to that model's own.
    if (!this.efforts().includes(this.effort())) delete this.last.effort[this.last.agent];
    this.picked(cx);
  }

  /** @param {string} effort @param {Context} cx */
  pickEffort(effort, cx) {
    this.last.effort[this.last.agent] = effort;
    this.picked(cx);
  }

  /** @param {"tab" | "space"} place @param {Context} cx */
  pickPlace(place, cx) {
    this.place = place;
    if (place !== "tab") this.modes = false;
    this.custom = null;
    this.text.focus();
    this.check(cx);
    cx.notify();
  }

  /**
   * Start in `dir` (picked by hand or from the recent list) until "Open in" changes.
   * @param {string} dir @param {Context} cx
   */
  inFolder(dir, cx) {
    this.custom = dir;
    this.menu = false;
    this.text.focus();
    this.check(cx);
    cx.notify();
    if (this.homes[dir] === undefined) cx.spawn(async () => { this.homes[dir] = await repoRoot(dir, this.machine); });
  }

  /** @param {string} dir @param {Context} cx */
  forget(dir, cx) {
    this.recent = this.recent.filter((x) => x !== dir);
    storeRecent(recentHomes().filter((x) => x !== dir));
    cx.notify();
  }

  /** @param {Context} cx */
  choose(cx) {
    this.menu = false;
    cx.spawn(async (cx) => {
      const picked = await chooseFolder(this.folder());
      if (picked) this.inFolder(picked, cx);
      else { this.text.focus(); cx.notify(); }
    });
  }

  close() {
    this.closed = true;
    this.ticker?.cancel();
    closeOverlay(props().overlay);
  }

  /** @param {Context} cx */
  start(cx) {
    const a = this.agent();
    if (!a || this.handing) return;
    // A pull request of another repo: the first press only shows the warning.
    if (this.looking && prLinks(this.text.value()).length) { this.waiting = true; cx.notify(); return; }
    // Asked to copy before the tab's conversation is found: it starts once it is.
    if (this.finding && this.place === "tab" && this.carry.on) { this.waiting = true; cx.notify(); return; }
    const wrong = this.warning();
    const key = wrong && `${wrong.repo} ${this.folder()}`;
    if (key && this.passed !== key) { this.passed = key; cx.notify(); return; }
    const model = this.model();
    const effort = this.effort();
    const argv = launchArgv(a.run, a.key, { model, effort: this.efforts().includes(effort) ? effort : null });
    // Keep what it started with as the last pick, picked or not.
    if (this.explicit() && model) {
      this.last.model[a.key] = model;
      if (effort) this.last.effort[a.key] = effort;
      this.save();
    }
    const task = this.text.value().trim();
    // Settled now: what is picked while a handoff is written changes nothing.
    const where = { place: this.place, folder: this.folder(), space: spaces().find((s) => s.active)?.id };
    const source = this.copying() ? this.source : null;
    if (!source) { this.launch(a.key, argv, task, where); return; }
    // Claude finds a conversation by the folder it was started in, so its fork starts there.
    if (this.mode() === "full") { this.launch(a.key, forkArgv(argv, source), task, { ...where, folder: source.cwd ?? where.folder }); return; }
    this.handing = true;
    this.handingSince = Date.now();
    this.modes = false;
    this.ticker = cx.timer.every(1000, (cx) => cx.notify());
    this.handoffTask = cx.spawn(async (cx) => {
      const handoff = await this.handoff(source);
      this.stopHanding();
      if (this.closed) return;
      if (handoff === null) { cx.notify(); return; }
      this.launch(a.key, argv, withHandoff(handoff, task, source.kind), where);
    });
    cx.notify();
  }

  stopHanding() {
    this.handing = false;
    this.ticker?.cancel();
    this.ticker = null;
    this.handoffTask = null;
  }

  /**
   * Stops waiting for the handoff, ends the hidden fork writing it and goes
   * back to the dialog.
   * @param {Context} cx
   */
  cancelHandoff(cx) {
    this.handoffTask?.cancel();
    this.release(true);
    this.stopHanding();
    this.text.focus();
    cx.notify();
  }

  /**
   * Lets go of the hidden fork's process id file: removed, and with `stop` the
   * fork is ended first.
   * @param {boolean} stop
   */
  release(stop) {
    const name = this.held;
    if (!name) return;
    this.held = null;
    exec("/bin/sh", ["-c", stop ? STOP : DROP, "sh", name], { timeout: 5000 })
      .catch((e) => console.log(`${MOD}: ${stop ? "stopping" : "tidying after"} the handoff: ${e instanceof Error ? e.message : e}`));
  }

  /**
   * The handoff a hidden fork of `source` writes, or null (and a notice) when it can't.
   * @param {Source} source @returns {Promise<string | null>}
   */
  async handoff(source) {
    const own = this.agents.find((x) => x.key === source.key);
    /** @param {string} body @returns {null} */
    const fail = (body) => {
      notify({ title: "Couldn't copy the context", body, level: "error" });
      return null;
    };
    if (!own) return fail(`${source.key} isn't installed here.`);
    // The source's own model, so the fork reads what the conversation was cached with.
    const cmd = handoffArgv(launchArgv(own.run, source.key, modelOf(source.argv)), source);
    const name = heldName(Date.now(), Math.random());
    this.held = name;
    try {
      const r = await exec("/bin/sh", ["-c", HELD, "sh", name, ...cmd], { cwd: source.cwd ?? this.here, timeout: HANDOFF_MS });
      this.release(false);
      const text = r.stdout.trim();
      if (r.code === 0 && text) return text;
      console.log(`${MOD}: handoff from ${source.id} failed (${r.code}): ${r.stderr.trim()}`);
      return fail(r.stderr.trim().split("\n").slice(-2).join(" ") || "The agent wrote nothing.");
    } catch (e) {
      console.log(`${MOD}: handoff from ${source.id}: ${e instanceof Error ? e.message : e}`);
      // It ran out of time or couldn't be waited for: it may still be there.
      this.release(true);
      return fail(e instanceof Error ? e.message : String(e));
    }
  }

  /**
   * Opens the agent: `argv` its command line, `task` its first message.
   * @param {string} key the agent's program key @param {string[]} argv @param {string} task
   * @param {{ place: "tab" | "space", folder: string, space?: string }} where space: the one a new tab goes in
   */
  launch(key, argv, task, { place, folder, space }) {
    // A worktree counts as its main checkout, so the list holds homes, not branches.
    if (!this.machine && this.homes[folder]) storeRecent(remembered(recentHomes(), this.homes[folder]));
    this.close();
    const how = { ...withTask(argv, key, task), folder };
    if (place === "space") run("space.new", how);
    else run("tab.new", { space, ...how });
  }

  /**
   * Draws folders' tiles: the tile of the space open there (its repo's icon,
   * else its letter, on its color), else the folder's letter on a plain tile.
   * Another machine's folders get plain tiles: the icons are of this one's.
   * @param {Theme} t
   * @returns {(id: string, dir: string, size: number) => Element}
   */
  tiles(t) {
    const ps = panes();
    const local = this.machine ? [] : spaces();
    const icons = this.machine ? {} : stringMap(shared(ICONS_KEY));
    const repos = stringMap(shared(DIRS_KEY));
    const colors = stringMap(shared(COLORS_KEY));
    return (id, dir, size) => {
      const space = spaceAt(dir, local, ps);
      const icon = icons[dir] || (space ? icons[placeOf(space, ps)] : "");
      const tile = h_flex().id(id).size(size).flex_none().rounded(size > 16 ? 5 : 4).items_center().justify_center()
        .bg(space ? /** @type {`#${string}`} */ (tileFill(colors[space.id], t)) : t.raised);
      if (icon) return tile.child(image(icon).w(size - 4).h(size - 4).flex_none().rounded(3));
      return tile.text_size(size * 0.58).font_bold().text_color(space ? "#ffffff" : t.muted)
        .child(avatarText(dirLabel(dir, repos, home())));
    };
  }

  /**
   * What the folder list shows: the folder it starts in, then the recent
   * homes, newest first. Each named by labels(), so the "in" button matches
   * its row.
   */
  choices() {
    const here = this.folder();
    const all = [here, ...this.recent.filter((d) => d !== here)];
    const names = labels(all, home());
    return all.map((dir, i) => ({ dir, name: names[i], recent: this.recent.includes(dir) }));
  }

  /**
   * The choices, then the folder picker. The folder it starts in comes first,
   * with no × unless it's a recent one.
   * @param {Theme} t
   */
  recentList(t) {
    const tile = this.tiles(t);
    /**
     * @param {string} id @param {Element} lead @param {string} name @param {string} path @param {boolean} on
     * @param {(cx: Context) => void} action
     * @param {((cx: Context) => void) | null} [remove] its × takes it off the list
     */
    const row = (id, lead, name, path, on, action, remove = null) => {
      const el = h_flex().id(id).h(28).pl(8).pr(4).gap(8).items_center().rounded(6)
        .bg(on ? t.selected : t.popover).cursor_pointer().hover((s) => s.bg(t.hover)).on_click((_e, cx) => action(cx))
        .child(lead)
        .child(div().flex_none().text_size(12.5).text_color(t.foreground).child(name))
        .child(div().flex_1().min_w(0).truncate().text_size(11.5).text_color(t.dim).child(path));
      if (!remove) return el;
      return el.child(h_flex().id(`${id}-x`).w(22).h(22).flex_none().items_center().justify_center().rounded(5)
        .text_size(13).text_color(t.dim).hover((s) => s.bg(t.raised).text_color(t.foreground))
        .tooltip("Remove from this list").on_click((_e, cx) => { cx.stop_propagation(); remove(cx); }).child("×"));
    };
    const rows = this.choices().map((c, i) => {
      const path = tilde(c.dir, home());
      /** @param {Context} cx */
      const select = (cx) => {
        if (i === 0) { this.menu = false; this.text.focus(); cx.notify(); return; }
        this.homes[c.dir] = c.dir; // a recent one is a home already
        this.inFolder(c.dir, cx);
      };
      return row(`na-r-${i}`, tile(`na-r-${i}-tile`, c.dir, 18), c.name, c.name === path ? "" : path, i === 0, select, c.recent ? (cx) => this.forget(c.dir, cx) : null);
    });
    return v_flex().ml(60).p(4).gap(1).rounded(8).border_1().border_color(t.input).bg(t.popover)
      .children(rows)
      .child(row("na-r-pick", h_flex().size(18).flex_none().items_center().justify_center()
        .child(svg(`${ICON_DIR}/folder.svg`).size(14).text_color(t.muted)), "Choose folder…", "", false, (cx) => this.choose(cx)));
  }

  /**
   * The line under the message when its pull request is another repo's: where
   * it is, and a button to start there instead when a checkout of it is known.
   * @param {Theme} t @param {import("./links.js").Mismatch} wrong
   */
  warningLine(t, wrong) {
    const there = wrong.folder;
    const held = this.passed === `${wrong.repo} ${this.folder()}`;
    const line = h_flex().id("na-warning").min_h(30).px(10).py(4).gap(8).items_center().rounded(8).border_1()
      .border_color(held ? t.blocked : t.input).bg(t.raised).text_size(12)
      .child(div().flex_none().text_color(t.blocked).child("⚠"))
      .child(div().flex_1().min_w(0).text_color(t.foreground)
        .child(`This pull request is in ${shortName(wrong.repo)}, not ${lastPart(this.folder())}.`))
      .when(held, (el) => el.child(div().flex_none().text_color(t.dim).child("⌘↵ again starts here anyway")));
    if (!there) return line;
    return line.child(h_flex().id("na-warning-go").h(22).px(8).flex_none().items_center().rounded(6)
      .bg(t.solid).text_color(t.solid_foreground).cursor_pointer().hover((s) => s.opacity(0.88))
      .tooltip(tilde(there, home())).on_click((_e, cx) => { this.homes[there] = there; this.inFolder(there, cx); })
      .child(`Start in ${lastPart(there)}`));
  }

  /**
   * "[x] Copy <mode ▾> context" and what that does; greyed out, with why on
   * hover, when it can't be done.
   * @param {Theme} t
   */
  carryRow(t) {
    const blocked = this.copyBlocked();
    const on = this.carry.on && !blocked;
    const mode = this.mode();
    const from = nameOf(this.source?.kind ?? "claude");
    const box = h_flex().size(14).flex_none().items_center().justify_center().rounded(4).border_1()
      .border_color(on ? t.accent : t.input).bg(on ? t.accent : t.background)
      .text_size(10).font_bold().text_color(t.solid_foreground).child(on ? "✓" : "");
    const check = h_flex().id("na-copy").h(26).gap(6).flex_none().items_center().text_size(12)
      .text_color(on ? t.foreground : t.muted)
      .when(Boolean(blocked), (el) => el.opacity(0.5).tooltip(/** @type {string} */ (blocked)))
      .when(!blocked, (el) => el.cursor_pointer().on_click((_e, cx) => this.pickCarry({ on: !this.carry.on }, cx)))
      .child(box).child("Copy");
    const pick = h_flex().id("na-mode").h(26).pl(8).pr(6).gap(6).flex_none().items_center().rounded(7).border_1()
      .border_color(t.input).bg(this.modes ? t.hover : t.raised).text_size(12).text_color(on ? t.foreground : t.muted)
      .when(Boolean(blocked), (el) => el.opacity(0.5).tooltip(/** @type {string} */ (blocked)))
      .when(!blocked, (el) => el.cursor_pointer().hover((s) => s.bg(t.hover))
        .on_click((_e, cx) => { this.modes = !this.modes; cx.notify(); }))
      .child(mode).child(div().text_color(t.dim).child(this.modes ? "▴" : "▾"));
    const what = !on ? ""
      : mode === "full" ? `an exact copy of this tab's ${from} conversation`
        : `a handoff ${from} writes from this tab, then your message`;
    return h_flex().items_center().gap(8)
      .child(div().w(52).flex_none().text_size(11.5).text_color(t.dim).child("Context"))
      .child(check).child(pick).child(div().text_size(12).text_color(t.foreground).opacity(on ? 1 : 0.5).child("context"))
      .child(div().flex_1().min_w(0).truncate().text_size(11.5).text_color(t.dim).child(what));
  }

  /**
   * The wait for the handoff, in place of the Context row: a spinner, how long
   * it has been, and Cancel.
   * @param {Theme} t
   */
  handingPanel(t) {
    const from = nameOf(this.source?.kind ?? "claude");
    const ms = Date.now() - this.handingSince;
    const hint = ms < SLOW_MS
      ? "Summarising the conversation for the new tab. This tab is untouched."
      : `Still going: long conversations take a few minutes. It gives up at ${clock(HANDOFF_MS)}.`;
    return h_flex().id("na-handing").px(12).py(10).gap(12).items_center().rounded(9).border_1()
      .border_color(t.accent).bg(t.raised)
      .child(svg(`${ICON_DIR}/spinner.svg`).size(16).flex_none().text_color(t.accent).spin(900))
      .child(v_flex().flex_1().min_w(0).gap(2)
        .child(div().text_size(13).font_medium().text_color(t.foreground).child(`${from} is writing the handoff`))
        .child(div().text_size(11.5).text_color(t.dim).child(hint)))
      .child(div().flex_none().text_size(15).font_medium().text_color(t.foreground).child(clock(ms)))
      .child(h_flex().id("na-handing-cancel").h(28).px(12).flex_none().items_center().rounded(7).border_1()
        .border_color(t.input).bg(t.popover).text_size(12).text_color(t.foreground).cursor_pointer()
        .hover((s) => s.bg(t.hover)).on_click((_e, cx) => this.cancelHandoff(cx)).child("Cancel"));
  }

  /** The copy modes; full greyed out, with why on hover, when it can't go to the picked agent. @param {Theme} t */
  modeList(t) {
    const full = this.fullBlocked();
    /** @param {Mode} mode @param {string} about @param {string | null} why */
    const row = (mode, about, why) => h_flex().id(`na-mode-${mode}`).h(28).px(8).gap(10).items_center().rounded(6)
      .bg(this.mode() === mode ? t.selected : t.popover)
      .when(Boolean(why), (el) => el.opacity(0.5).tooltip(/** @type {string} */ (why)))
      .when(!why, (el) => el.cursor_pointer().hover((s) => s.bg(t.hover)).on_click((_e, cx) => this.pickCarry({ mode, on: true }, cx)))
      .child(div().w(76).flex_none().text_size(12.5).text_color(t.foreground).child(mode))
      .child(div().flex_1().min_w(0).truncate().text_size(11.5).text_color(t.dim).child(about));
    return v_flex().ml(60).w(440).p(4).gap(1).rounded(8).border_1().border_color(t.input).bg(t.popover)
      .child(row("compacted", "a handoff summary; any agent, smaller and cheaper", null))
      .child(row("full", "the whole conversation; the same agent only", full));
  }

  render() {
    const t = /** @type {Theme} */ (theme());
    const wrong = this.warning();
    const catalog = this.catalog[this.last.agent];
    const explicit = this.explicit();
    const model = this.model();
    const effort = this.effort();
    const efforts = this.efforts();

    /**
     * @param {string} id @param {string} text @param {boolean} on @param {(cx: Context) => void} action
     * @param {Element | null} [lead] an icon before the text
     */
    const chip = (id, text, on, action, lead = null) => h_flex().id(id).h(26).px(10).gap(6).flex_none().items_center().rounded(7).border_1()
      .border_color(on ? t.accent : t.input).bg(on ? t.selected : t.raised).text_color(on ? t.foreground : t.muted)
      .text_size(12).cursor_pointer().hover((s) => s.opacity(0.85)).on_click((_e, cx) => action(cx))
      .when(Boolean(lead), (el) => el.child(/** @type {Element} */ (lead))).child(text);
    // A one-color glyph takes the chip's text color; a picture keeps its own.
    /** @param {Agent} a @param {boolean} on */
    const agentIcon = (a, on) => !a.icon ? null
      : a.tint ? svg(a.icon).size(14).flex_none().text_color(on ? t.foreground : t.muted) : image(a.icon).w(14).h(14).flex_none();
    /** @param {string} name @param {boolean} on */
    const glyph = (name, on) => svg(`${ICON_DIR}/${name}.svg`).size(13).flex_none().text_color(on ? t.foreground : t.muted);
    /** @param {string} text */
    const label = (text) => div().w(52).flex_none().pt(5).text_size(11.5).text_color(t.dim).child(text);
    /** @param {string} text */
    const note = (text) => div().pt(5).text_size(12).text_color(t.dim).child(text);
    /** @param {string} name @param {import("gpui-kit").Element[]} chips */
    const line = (name, chips) => h_flex().items_start().gap(8).child(label(name))
      .child(h_flex().flex_1().min_w(0).flex_wrap().gap(6).children(chips));

    const all = catalog?.models ?? [];
    const shown = this.filter ? all.filter((m) => `${m.id} ${m.name ?? ""}`.toLowerCase().includes(this.filter)) : all;
    const models = [
      ...(explicit ? [] : [chip("m-default", DEFAULT, model === DEFAULT, (cx) => this.pickModel(DEFAULT, cx))]),
      ...shown.map((m) => chip(`m-${m.id}`, m.name ?? m.id, model === m.id, (cx) => this.pickModel(m.id, cx))),
    ];
    const agents = this.agents.length
      ? this.agents.map((a) => {
        const on = a.key === this.last.agent;
        return chip(`a-${a.key}`, a.name, on, (cx) => this.pickAgent(a.key, cx), agentIcon(a, on));
      })
      : [note(this.failed ? "Couldn't list the installed agents." : "looking…")];
    const filter = Input.new(this.find).h(26).px(8).rounded(7).border_1().border_color(t.input).bg(t.background)
      .text_size(12).text_color(t.foreground);
    const folder = h_flex().id("na-folder").min_w(0).h(26).pl(4).pr(6).gap(6).items_center().rounded(7)
      .text_size(12).text_color(t.muted).cursor_pointer()
      .bg(this.menu ? t.hover : t.popover).hover((s) => s.bg(t.hover)).tooltip(tilde(this.folder(), home()))
      .on_click((_e, cx) => { this.menu = !this.menu; cx.notify(); })
      .child(this.tiles(t)("na-folder-tile", this.folder(), 18))
      .child(div().truncate().child(`in ${this.choices()[0].name}`))
      .child(div().flex_none().text_color(t.dim).child(this.menu ? "▴" : "▾"));
    const go = h_flex().id("na-go").h(32).px(14).items_center().rounded(8).bg(t.solid).text_color(t.solid_foreground)
      .text_size(12.5).font_medium().cursor_pointer()
      .hover((s) => s.opacity(0.88)).on_click((_e, cx) => this.start(cx)).child(this.waiting ? "Checking…" : "Start");

    return v_flex().id(MOD).track_focus(this.handle)
      .on_key_down((e, cx) => {
        if (e.key !== "escape") return;
        if (this.handing) this.cancelHandoff(cx);
        else if (this.menu || this.modes) { this.menu = false; this.modes = false; cx.notify(); } else this.close();
        cx.stop_propagation();
      })
      .w_full().p(18).gap(12).bg(t.popover).text_color(t.foreground)
      .child(h_flex().items_center()
        .child(div().flex_1().text_size(15).font_semibold().child("New agent"))
        .child(div().text_size(11).text_color(t.dim).child(this.handing ? "esc cancel" : "⌘↵ start · esc close")))
      .child(Textarea.new(this.text).w_full().p(10).rounded(9).border_1().border_color(t.accent).bg(t.background)
        .text_size(13).text_color(t.foreground))
      .when(Boolean(wrong), (el) => el.child(this.warningLine(t, wrong)))
      .child(line("Agent", agents))
      .child(h_flex().items_start().gap(8)
        .child(label("Model"))
        .child(v_flex().flex_1().min_w(0).gap(6)
          .when(all.length > 12, (el) => el.child(filter))
          .child(h_flex().id("na-models").max_h(132).flex_wrap().items_start().content_start().gap(6).overflow_y_scroll()
            .children(catalog ? models : [note("looking…")]))))
      .when(efforts.length > 0, (el) => el.child(line("Effort", (explicit ? efforts : [DEFAULT, ...efforts])
        .map((e) => chip(`e-${e}`, e, effort === e, (cx) => this.pickEffort(e, cx))))))
      .child(h_flex().items_center().gap(8)
        .child(label("Open in").pt(0))
        .child(chip("p-tab", "new tab", this.place === "tab", (cx) => this.pickPlace("tab", cx), glyph("terminal", this.place === "tab")))
        .child(chip("p-space", "new space", this.place === "space", (cx) => this.pickPlace("space", cx), glyph("layers", this.place === "space")))
        .child(folder)
        .child(div().flex_1())
        .when(!this.handing, (el) => el.child(go)))
      .when(this.menu, (el) => el.child(this.recentList(t)))
      .when(this.handing, (el) => el.child(this.handingPanel(t)))
      .when(!this.handing && this.place === "tab", (el) => el.child(this.carryRow(t)))
      .when(this.modes, (el) => el.child(this.modeList(t)));
  }
}
