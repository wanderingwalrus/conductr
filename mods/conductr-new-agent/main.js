// @ts-check
// New agent: a dialog with a text area for the first message, and a choice of
// agent, model and effort. Cmd-enter (or Start) opens it in a new tab or a
// new space; esc closes. props: { place?: "tab" } opens it set to a new tab.
//
// Agents are the installed ones Herdr knows (knownAgents). What each offers:
// catalog.js. What is chosen from that: choice.js. The folder names and the
// recent folders: folders.js. Pull request links in the message, and whether
// the folder is a checkout of their repo: links.js.

import { View, div } from "gpui-kit";
import { v_flex, h_flex, TextareaState, Textarea, InputState, Input } from "gpui-base";
import { run, props, closeOverlay, shared, setShared, theme, spaces, panes, focused, knownAgents, pickFolder, exec, home, checking, window } from "herdr";
import { DEFAULT, LAST_KEY, agentKind, flagsFor, launchArgv, parseLast, withTask } from "./lib/agent-flags.js";
import { catalogFor } from "./catalog.js";
import { chosenEffort, chosenModel, effortsOn, parseJson } from "./choice.js";
import { checkoutOf, labels, lastPart, parseRecent, remembered, tilde } from "./folders.js";
import { LOOK, mismatch, parseCheckouts, prLinks, shortName } from "./links.js";

/** @typedef {Record<string, `#${string}`>} Theme theme() as the color it is */
/** @typedef {import("gpui-kit").Context} Context */
/** @typedef {import("./choice.js").Catalog} Catalog */
/** @typedef {Awaited<ReturnType<typeof knownAgents>>[number]} Agent */
/** @typedef {import("./links.js").Checkout} Checkout */

const MOD = "conductr-new-agent";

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
    this.text = TextareaState.new({ placeholder: "What should it do? (optional)", rows: 6 });
    // Whichever enter the textarea submits on, shift-enter stays a new line.
    this.text.on("submit", (e, cx) => (e?.shift ? this.text.replace("\n") : this.start(cx)));
    this.text.on("change", (_e, cx) => { this.check(cx); cx.notify(); });
    this.find = InputState.new({ placeholder: "filter models" });
    this.find.on("change", (_e, cx) => { this.filter = this.find.value().toLowerCase(); cx.notify(); });
    this.find.on("submit", (_e, cx) => this.start(cx));
    this.handle = cx.focus_handle();
    this.text.focus();
    // The dialog takes the keyboard as it opens: take it back once it has.
    cx.timer.after(300, () => this.text.focus());
    if (checking()) return;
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

  close() { closeOverlay(props().overlay); }

  /** @param {Context} cx */
  start(cx) {
    const a = this.agent();
    if (!a) return;
    // A pull request of another repo: the first press only shows the warning.
    if (this.looking && prLinks(this.text.value()).length) { this.waiting = true; cx.notify(); return; }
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
    const folder = this.folder();
    // A worktree counts as its main checkout, so the list holds homes, not branches.
    if (!this.machine && this.homes[folder]) storeRecent(remembered(recentHomes(), this.homes[folder]));
    this.close();
    const how = { ...withTask(argv, a.key, task), folder };
    if (this.place === "space") run("space.new", how);
    else run("tab.new", { space: spaces().find((s) => s.active)?.id, ...how });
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
    /**
     * @param {string} id @param {string} name @param {string} path @param {boolean} on
     * @param {(cx: Context) => void} action
     * @param {((cx: Context) => void) | null} [remove] its × takes it off the list
     */
    const row = (id, name, path, on, action, remove = null) => {
      const el = h_flex().id(id).h(28).pl(10).pr(4).gap(10).items_center().rounded(6)
        .bg(on ? t.selected : t.popover).cursor_pointer().hover((s) => s.bg(t.hover)).on_click((_e, cx) => action(cx))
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
      return row(`na-r-${i}`, c.name, c.name === path ? "" : path, i === 0, select, c.recent ? (cx) => this.forget(c.dir, cx) : null);
    });
    return v_flex().ml(60).p(4).gap(1).rounded(8).border_1().border_color(t.input).bg(t.popover)
      .children(rows)
      .child(row("na-r-pick", "Choose folder…", "", false, (cx) => this.choose(cx)));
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

  render() {
    const t = /** @type {Theme} */ (theme());
    const wrong = this.warning();
    const catalog = this.catalog[this.last.agent];
    const explicit = this.explicit();
    const model = this.model();
    const effort = this.effort();
    const efforts = this.efforts();

    /** @param {string} id @param {string} text @param {boolean} on @param {(cx: Context) => void} action */
    const chip = (id, text, on, action) => h_flex().id(id).h(26).px(10).flex_none().items_center().rounded(7).border_1()
      .border_color(on ? t.accent : t.input).bg(on ? t.selected : t.raised).text_color(on ? t.foreground : t.muted)
      .text_size(12).cursor_pointer().hover((s) => s.opacity(0.85)).on_click((_e, cx) => action(cx)).child(text);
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
      ? this.agents.map((a) => chip(`a-${a.key}`, a.name, a.key === this.last.agent, (cx) => this.pickAgent(a.key, cx)))
      : [note(this.failed ? "Couldn't list the installed agents." : "looking…")];
    const filter = Input.new(this.find).h(26).px(8).rounded(7).border_1().border_color(t.input).bg(t.background)
      .text_size(12).text_color(t.foreground);
    const folder = h_flex().id("na-folder").min_w(0).h(26).px(6).gap(4).items_center().rounded(7)
      .text_size(12).text_color(t.muted).cursor_pointer()
      .bg(this.menu ? t.hover : t.popover).hover((s) => s.bg(t.hover)).tooltip(tilde(this.folder(), home()))
      .on_click((_e, cx) => { this.menu = !this.menu; cx.notify(); })
      .child(div().truncate().child(`in ${this.choices()[0].name}`))
      .child(div().flex_none().text_color(t.dim).child(this.menu ? "▴" : "▾"));
    const go = h_flex().id("na-go").h(32).px(14).items_center().rounded(8).bg(t.solid).text_color(t.solid_foreground)
      .text_size(12.5).font_medium().cursor_pointer()
      .hover((s) => s.opacity(0.88)).on_click((_e, cx) => this.start(cx)).child(this.waiting ? "Checking…" : "Start");

    return v_flex().id(MOD).track_focus(this.handle)
      .on_key_down((e, cx) => {
        if (e.key !== "escape") return;
        if (this.menu) { this.menu = false; cx.notify(); } else this.close();
        cx.stop_propagation();
      })
      .w_full().p(18).gap(12).bg(t.popover).text_color(t.foreground)
      .child(h_flex().items_center()
        .child(div().flex_1().text_size(15).font_semibold().child("New agent"))
        .child(div().text_size(11).text_color(t.dim).child("⌘↵ start · esc close")))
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
        .child(chip("p-tab", "new tab", this.place === "tab", (cx) => this.pickPlace("tab", cx)))
        .child(chip("p-space", "new space", this.place === "space", (cx) => this.pickPlace("space", cx)))
        .child(folder)
        .child(div().flex_1())
        .child(go))
      .when(this.menu, (el) => el.child(this.recentList(t)));
  }
}
