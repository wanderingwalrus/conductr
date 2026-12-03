# Conductr

Herdr's main window, set up for the way Conductor users work: one Space per
piece of work, grouped into named sections, each Space named after what its
agent is doing and marked with its repo's own icon, and a dialog on `cmd-n`
that starts an agent with a first message, a model and an effort level.

![Conductr](preview.png)

## What you see

Herdr's `main` layout, with the same regions and sizes: a 268px sidebar (brand
bar 46px, Spaces list, Agents list, footer 69px) and the work area (tab bar
42px, the shown tab's panes as cards with a 30px header, a 28px status bar).
Three things differ.

**Spaces list.** A 31px title row: "Spaces", a folder-plus button (new
section) and a plus button (new space). Below it the spaces, in sections:

- A section header is 26px: a chevron, the section's name in 11px medium dim
  text, and the number of spaces in it, or "empty".
- A space row is 30px (28px for a nested worktree, indented under its main
  checkout with a branch glyph): an 18px rounded tile, the space's name, then in dim
  11.5px text its repo and branch where they add something, `↑n` in green and
  `↓n` in red.
- While an agent in the space is working, needs you or is done, the row ends
  in that status instead of `↑n` `↓n`, drawn as the agents list draws it: a
  12px spinner, a 14px "!" badge, or a 7px filled dot. The most urgent one
  shows (needs you, then done, then working). Idle spaces keep the counts.
- Under a space's row, one 18px line for each pull request tracked on it,
  in dim 11px text starting under the name: `#12`, its state (open in
  green, draft dim, merged in the accent color, closed in red), one mark for
  the stage it is at, "conflicts" in red when it has them, then its title
  (a leading `[KEY-123]` dropped). The first five show, then "+N more",
  which opens the rest ("fewer" closes it). Merged and closed lines are at
  0.6 opacity. Hover shows the title, the link and what the mark means.
- The tile is filled with the space's color. Inside it is the repo's own icon
  at 14px when the repo has one, else the first letter of the repo's name
  (else the folder's; `~` at home) in bold white.
- Spaces in no section come where the person put them among the sections,
  last by default. When a section sits above them, a 1px rule separates them.
- Narrower than 160px the list is a rail: numbered cells, and a short rule in
  place of each section header.

**Agents list.** Herdr's own. In the priority view and for pinned agents,
where Herdr's row names the agent's space, the row shows the space's tile
instead (hover says the name), and the agent's own label takes the room.

**New agent dialog** (720px wide): the title with "⌘↵ start · esc close", a
six-row text area, then rows of chips: Agent, Model (a filter field appears
above 12 models; the chips scroll past 132px), Effort, and Open in ("new tab",
"new space", a folder button "in <name> ▾") with a solid Start button at the
right. The picked chip has an accent border on the selected color.
Under it, with "new tab" picked, a Context row: a "Copy" checkbox, a "compacted ▾" / "full ▾" mode
button and the word "context", then a dim line saying what it will do. A
part that can't be used is at half strength, with why on hover. Each agent
chip leads with the agent's own icon; "new tab" and "new space" with Herdr's
terminal and layers icons. The folder button and each row of its list lead
with the tile of the space open in that folder (its repo's icon, else its
letter, on its color), else the folder's letter on a plain tile; "Choose
folder…" with a folder icon.

## How it behaves

Agent status is shown as Herdr's `agents` mod shows it. The spaces list adds
it to each space's row (above); Herdr's own shows it only in its narrow rail.

**Sections**

- The folder-plus button opens a 380px dialog: a name field, a quiet
  "Above / Below the loose spaces" dropdown, Cancel and Create. The current
  space goes into the new section.
- Click a header to fold or unfold it. Right-click it for the same dialog
  with Delete and Rename. Deleting a section puts its spaces back in none.
- Drag a space onto a header: it moves into that section. Onto another space:
  it goes beside that space and into its section. Onto the "Spaces" title
  (which then reads "Out of its section") or onto the rule over the loose
  spaces: out of its section.
- Right-click a space for its menu (a 240px popup): Rename, the worktree
  rows Herdr's menu has (in a git repo), then under a rule "Move to ‹name›"
  for every section but the one it is in, "Remove from section" when it is
  in one, and "New section…", which opens the dialog with that space going
  into it; then under a rule Close. ↑/↓ move, Enter runs, Esc closes.
  With more than two sections in all (above and below the loose spaces),
  two are listed: the sections spaces were last put in (by this menu, a
  drag or the dialog), newest first, filled up with the first drawn that
  are not its own. Under them
  "Move to… ›" turns the same popup to a "‹ Move to" row that goes back,
  every section by name alone (its own with a check in place of the
  folder), and under a rule "New section…",
  which is then not on the first rows. → and ← turn it too.
  For a worktree nested under its main checkout the section rows move the
  checkout and name it, cut to 16 characters: `Move "‹checkout›" to ‹name›`,
  in a 320px popup.
- A worktree space is left where it is dragged, drawn as an ordinary space,
  and after its name comes only its branch: its tile stands for the repo.
  With `"props": { "nestWorktrees": true }` on the `spaces` block it is moved
  under its main checkout's, as Herdr does, and stays in that checkout's
  section.
- Drag a header onto another header: the sections reorder, with a 2px accent
  line showing which side it lands. Onto the title ("To the top"): first.
  Onto the rule: just below the loose spaces.
- Empty sections show on this computer only, as somewhere to drag into.

**Pull request lines**

- A pull request is tracked on a space by a terminal in it:
  `mods/conductr-spaces/space-pr.sh add <url | owner/repo#n>...` (`rm` takes
  one off; `add` alone takes the current branch's, from `gh pr view`). The
  script only writes the terminal's `prs.add` / `prs.rm` label; the list
  reads the labels every 2 seconds, moves what they hold into shared state
  under the terminal's space, and clears them. Links are GitHub
  (`github.com/o/r/pull/1`) or Bitbucket (`bitbucket.org/w/r/pull-requests/1`).
- A space's branch's own pull request is added without being asked. For each
  space on this computer on a branch other than `main` or `master` (not
  detached), `gh pr view --json url` runs in its folder, two at a time: when
  the space lands on the branch, and every 5 minutes after (one may have been
  opened since). As with status, each signed-in `gh` account is tried. What
  it finds is added to the space unless it was untracked there before.
  `"props": { "branchPrs": false }` on the `spaces` block turns this off.
- Lines come open first, then draft, merged, closed; within a state by
  stage, worst first; then the one changed last.
- The stage is the worst thing still in an open PR's way, one of: `✗` a
  check is failing; `○` nobody but the author (and bots) has reviewed or
  commented; `💬n` n open threads someone else started that the author
  hasn't answered last; `↻` nobody has approved; `✓` approved and answered;
  `✓ queued` in the merge queue (only failing checks outrank that).
- Click a line to open the pull request in the browser (`open`, else
  `xdg-open`). Right-click for its menu (a 220px popup,
  `conductr-space-menu`): "Untrack #n", and with more than one line on the
  space "Untrack all n". Either says in a notification how to add one back.
  What is untracked, by the menu or by `space-pr.sh rm`, is remembered for
  that space so the branch lookup doesn't bring it back; adding it with
  `space-pr.sh add` forgets that. A closed space's lists are dropped.
- Status is asked for when the list changes and every 2 minutes, and the last
  answer is kept (localStorage `space-prs.last`) so a restart shows it at
  once. By default it is one GraphQL request per pull request through `gh`
  (`prs-github.js`), four at a time, to github.com. When the active `gh`
  account can't read a repo, each other signed-in account is tried. A merged
  pull request is not asked about again. One that can't be reached keeps what
  was last known; one never read says "not found". Without `gh`, one
  notification says so.
- Another source: `"props": { "prStatus": ["my-command", "--flag"] }` on the
  `spaces` block. The command is run with every tracked link added as
  arguments (up to 5 minutes) and prints a JSON list with one object per
  pull request it found: `{ "url", "found": true, "title", "state": "OPEN" |
  "DRAFT" | "MERGED" | "CLOSED", "failed": ["check name"], "pending": 0,
  "passed": 3, "unanswered": 0, "approvals": 1, "reviewed": true, "queued":
  false, "conflicts": false, "updated": "2026-12-01T10:00:00Z" }`. This is
  how Bitbucket, GitLab or a GitHub Enterprise host get a status; without it
  a Bitbucket line says "no status".

**Resuming Claude after a reboot** (`conductr-resume`)

- Herdr's core keeps terminals across an app restart, but a reboot ends it
  and each pane comes back as a plain shell.
- With herdr-core 0.1.23 or newer the core restarts Claude itself. A Claude
  Code SessionStart hook, `mods/conductr-resume/claude-hook.sh`, runs when a
  session starts, is resumed or is cleared, and sends the core an OSC 7577
  resume report for that Claude: `claude <flags> --resume <id>`, in its
  folder. It writes the report to Claude's own terminal, signed with the
  token the core puts in each terminal (`OSC7577_TOKEN`), and labels the
  terminal `claude.resume.core=<id>`. The core keeps the report while that
  Claude runs, drops it when Claude quits, and starts it when the terminal is
  lost. Its Claude is its nearest parent process with a session file
  (`<Claude's folder>/sessions/<pid>.json`); that file must be interactive
  and name the session the hook was given, and that process must be the
  terminal's foreground program (`hc get`, read with `jq`, asked again for a
  few seconds after a start), so a `claude -p` that a Claude runs as a tool
  changes nothing. Without `jq` the foreground isn't checked and no flags
  are carried. Outside a herdr-core terminal it does nothing, and it always
  exits 0. Add it to `~/.claude/settings.json`:
  `"hooks": { "SessionStart": [{ "hooks": [{ "type": "command", "command":
  "sh '<herdr app folder>/mods/conductr-resume/claude-hook.sh'", "timeout": 10 }] }] }`.
- The rest is the fallback, for terminals the core didn't restart (opened
  before 0.1.23, no hook, or its restart failed). Every 5 seconds, while Claude
  runs in a local terminal, its session id, folder and start flags are
  written on the terminal as the label `claude.resume`, stamped with when
  that core started (`hc server status`).
- A terminal that is still a bare shell once the core has been up 20
  seconds (90 when it carries a `claude.resume.core` label: the core is
  expected to restart that one) and carries a label from an older core
  gets `cd '<folder>' && claude <flags> --resume <id>` sent to it, once, and
  a notification counts them. A label from this core on a shell is a
  session you quit: it is cleared, and so is `claude.resume.core`, also when
  it is left on a shell with no label. Waiting first is what keeps Claude
  from being started twice: by then a Claude the core restarted is running,
  and only a bare shell is typed into. Session files are read from
  `CLAUDE_CONFIG_DIR` when your environment sets it, else `~/.claude`.
- Flags carried are the ones `claude --help` lists and that still make sense
  (`--model`, `--effort`, `--permission-mode`, `--dangerously-skip-permissions`,
  `--add-dir`…). The first message, flags that pick a session, and any flag
  it doesn't know are left out.

**Space names.** Once a second, each space Herdr named itself, or that
Conductr named last, takes the best name there is: its only tab's name when
you named that tab; else its first Claude session's `/rename` name; else that
session's terminal title without its spinner, cut at a word to 32 characters
with "…". A name you give a space yourself is never touched. With nothing to
go by, a space Conductr named gets Herdr's name back. Renaming a space to ""
hands it back.

**New agent dialog**

- Agents are the installed ones, most picked first. The last agent, and each
  agent's last model and effort, are remembered.
- Claude and Codex always name a model and an effort: until one is picked,
  the agent's own configured default, else its first model and that model's
  default effort. Other agents offer a "default" chip that adds no flag.
- "new space" starts in the main checkout of the focused terminal's repo;
  "new tab" in the focused terminal's folder, so a worktree stays itself.
- The folder button lists that folder, the last 10 folders an agent was
  started in (× removes one), and "Choose folder…".
- **Copy context** carries the focused tab's conversation into the new agent
  in a new tab. It shows only with "new tab" picked. It finds that conversation from the tab's
  process: Claude's `~/.claude/sessions/<pid>.json`, else Codex's logs
  database (the newest thread whose session file's `source` is a word, not a
  helper's object). Neither way touches the old tab.
  - **full** starts the new agent on a fork of it: `claude --resume <id>
    --fork-session` (in the folder that conversation was started in, where
    Claude keeps it, whatever folder is picked), `codex fork <id>`. Only to the same agent: with another
    picked, "full" is greyed out ("Full copies only to Claude: Codex can't
    read a Claude conversation…") and it copies compacted.
  - **compacted** runs a hidden fork that keeps nothing and may only read (`claude -p
    --permission-mode plan --resume <id> --fork-session
    --no-session-persistence`, `codex exec --ephemeral -s read-only fork
    <id>`) asking for a handoff, with the old tab's model. While it is
    written (up to 5 minutes), a panel takes the Context row's place and Start
    goes: a spinner, "Claude is writing the handoff", a clock counting up
    (0:23), a dim line that after a minute says long conversations take a few
    minutes, and Cancel (esc too). The fork is started through `sh`, which files
    its process id under a random name in `$TMPDIR` and then becomes it; Cancel
    sends that process a TERM, and the file goes either way. Where it
    opens is settled when Start is pressed: picks made during the wait change
    nothing. Then
    the new agent starts with the handoff, then the typed message. Any agent can take it. If it
    fails, a notice says why and the dialog stays open.
  - Greyed out, with why, when the tab isn't running Claude or Codex, its
    conversation can't be found, or the space is on another machine.
  - The checkbox and mode are remembered (localStorage `new-agent.carry`).
- Enter in the text area or the filter starts it; shift-enter is a new line.
  Esc closes the folder list first, then the dialog.

**Keys** (`keys.json`)

| Key | Does |
| --- | --- |
| `cmd-n` | the New agent dialog |
| `cmd-shift-t` | the New agent dialog, set to a new tab |
| `cmd-t` | a new tab in this tab's folder running the same agent, with the model and effort it was started with |
| `cmd-shift-n` | a new space running the agent, model and effort last picked in the dialog (Claude until then) |
| `cmd-shift-a` | archive the current space: a worktree through the Remove worktree dialog, anything else is closed after Herdr asks |

The worktree dialog is Herdr's, with Cancel and Create / Remove buttons added
beside its key hint. Remove is in the `blocked` color. A worktree Claude Code
locked (`claude session … (pid N start …)`) is unlocked and removed once the
space is closed and that process is gone (`lock.js`: `env LC_ALL=C TZ=UTC
ps -p N -o lstart=` prints nothing, or a start time more than 2 seconds from
the lock's; a date it can't read counts as still running). If that session still
runs, the space is closed and a notification says the worktree was kept. Any
other lock shows its reason and turns Remove into Close space, which closes
the space and keeps the worktree.

## Built from

- `layouts/conductr.json`: Herdr's `main` layout (0.1.18). The `spaces` block
  shows `conductr-spaces`, the `agents` block `conductr-agents`, and a block
  of 0px in the sidebar column runs `conductr-renamer`, and another
  `conductr-resume`. Shipped mods it still
  uses: `workspace-chrome`, `tabs`, `pane`, `files`, `changes`,
  `workspace-status`, `menu` (for tabs, panes and the empty area; a space's
  menu is `conductr-space-menu`).
- `mods/conductr-spaces`: Herdr's `spaces` mod, `main.js` changed only on
  lines ending `// +sections`, `// +icons`, `// +shortcuts`, `// +loose`,
  `// +status` or `// +prs`. Added:
  `sections-view.js` (headers, the rule, drag targets), `tile.js`, `worktrees.js`,
  `status.js` (the agent status mark), `prs.js` (the pull request lines; how
  an answer reads is `prs-model.js`, what a link is and how the stored lists
  change `lib/pr-list.js`, GitHub's answer
  `prs-github.js`), `space-pr.sh`,
  `shortcuts.js` (a `nextCommand()` loop for `archive`, `same-agent`,
  `new-space`, `new-agent-tab`).
- `mods/conductr-agents`: Herdr's `agents` mod, changed on lines ending
  `// +icons`. Added: `icons.js`, and `space-icon.sh`, which `exec` runs once
  per folder per start. It picks an icon from the repo's tracked files
  (`app/icon.png`, an apple touch icon, a sized icon, an iOS app icon, a
  favicon, a logo) and copies it into `mods/conductr-agents/space-icons/`:
  an SVG as it is, anything else as a 64px PNG with `sips`.
- `mods/conductr-worktree`: Herdr's `worktree` mod, changed on lines ending
  `// +buttons`. Added: `buttons.js`.
- `mods/conductr-section`: the section dialog. props `{ section }` to edit
  one, `{ space }` for a new one holding that space.
- `mods/conductr-space-menu`: a space's right-click menu, from the Space
  part of Herdr's `menu` mod. props `{ target: { id }, main }`: the space
  clicked, and the main checkout's space when it is a worktree nested under
  one. The worktree rows open `conductr-worktree`. Which section rows show
  is `moveChoices` in `lib/sections.js`. With `pr` (a pull request link) in
  its props it is that line's menu instead; how the lists change is
  `lib/pr-list.js`, which `conductr-spaces` shares.
- `mods/conductr-new-agent`: the dialog. props `{ place: "tab" }` opens it
  set to a new tab. `catalog.js` finds each agent's models: Claude's aliases
  and `~/.claude/settings.json`; Codex's `~/.codex/models_cache.json` and
  `config.toml`; `opencode models` and `agy models` through the login shell
  (agy lists each effort as its own model, `gemini-4-neon-high`; the dialog
  shows one model, `gemini-4-neon`, with those efforts, and starts it with
  `--model gemini-4-neon --effort high`, as agy refuses the two together). A `models.json`
  beside it adds or replaces entries by agent key:
  `{ "gemini": { "models": ["a", "b"], "efforts": ["low"] } }`.
  The first message goes as Herdr's `task` (a trailing word), except to
  OpenCode, which reads a trailing word as a folder: it gets `--prompt`; and
  agy, which gets `-i` (its `--prompt` runs one turn and quits).
  `links.js` checks a pull request link in the message against the folder
  it starts in: any link ending `/pull/1`, `/pull-requests/1`,
  `/pullrequest/1` or `/merge_requests/1`, on any host, is compared with the
  folder's git remotes. When none matches, a line under the message says
  which repo the link is in, the first `cmd-enter` is held back, and the
  second starts anyway. When a checkout of that repo is among the recent
  folders, the open spaces' folders or the folders beside them, a "Start in"
  button switches to it.
- `sounds/choo-choo-steam.mp3`: an optional done sound, 1.3s: two toots of a
  steam whistle (a 4:5:6 chord on 520Hz, a short toot then a long one, a
  trace of hiss). Nothing plays it until `settings.json` names it:
  `"sounds": { "done": "sounds/choo-choo-steam.mp3" }`.
- `mods/conductr-resume`: `plan.js` decides what to label, clear and resume
  (and which flags carry); `main.js` reads `hc server status --json`,
  `hc get <terminal> --json` and `~/.claude/sessions/<pid>.json`, and types
  with `hc send`.
- `mods/conductr-renamer`: `plan.js` decides the renames; `main.js` reads
  `hc get <terminal> --json` for Claude's process id and
  `~/.claude/sessions/<pid>.json` for its session name.
- Each mod's `lib/` holds its own copy of code two mods use: a mod can only
  import from its own folder.
- Shared state: `space.sections` (`{ list: [{ id, name } | { id: "loose" }],
  of: { spaceId: sectionId }, folded: [id], recent: [sectionId] }`), `space.icons` and
  `space.dirs` (by folder), `new-agent.last` (`{ agent, model, effort }`),
  `space.prs` (`{ spaceId: [pull request link] }`, in the order added),
  `space.prs.dismissed` (the same shape: the ones untracked on each space),
  and Herdr's own `space.colors`. Terminal labels: `prs.add`, `prs.rm`,
  `claude.resume`.
- Commands: `space.new`, `space.close`, `space.move`, `space.select`,
  `space.rename`, `tab.new`. Programs: `git`, `sh`, `sips`, `hc`, `ps`,
  `gh` (pull request lines), `sqlite3` (finding a Codex tab's conversation),
  `open` or `xdg-open`, `opencode`, `agy`, and on macOS `defaults` (to open the folder picker where the
  dialog is pointing).

## Watch out

- The three cloned mods do not get Herdr's updates. They were cloned at
  0.1.18; on a much newer Herdr, rebuild them from its shipped mods and put
  the tagged lines back.
- The mods name each other (`conductr-section`, `conductr-worktree`,
  `conductr-space-menu`,
  `conductr-new-agent`, and the `mods/conductr-agents/` path of the icon
  script; agents' instructions name `mods/conductr-spaces/space-pr.sh`). Renaming one means changing those too.
- A mod command reaches only a mod on screen, which is why the shortcuts live
  in the Spaces list rather than in the dialog.
- Space names follow Claude only; other agents' spaces keep Herdr's names.
  Resuming after a reboot is Claude only too, and both read `~/.claude/`
  (a `CLAUDE_CONFIG_DIR` elsewhere is not followed).
- Pull request lines show only what a terminal added with `space-pr.sh`:
  nothing is found by itself. Agents have to be told to run it (README).
  They need `gh` signed in; `jq` is used when present.
- The resume line is typed into the shell (`cd '…' && claude … --resume …`):
  it expects sh, bash, zsh or fish at a prompt.
- Models and recent folders are read from this computer, also when the shown
  space is on another machine. Recent folders are kept for local spaces only.
- PNG and ICO icons need macOS (`sips`); elsewhere only SVG icons show.
  Spaces on other machines always show a letter.
- `keys.json` uses `cmd`. On Linux and Windows pick other keys; `ctrl-t` and
  `ctrl-n` belong to the shell.
- Reads outside its own folder: `~/.claude/`, `~/.codex/`, and each space's
  repo (git, and the icon file). With a pull request link in the message, also
  the git remotes of the folders beside the recent and open ones. Network:
  only `gh` (or the layout's `prStatus` command), asking about tracked pull
  requests.

## Done when

- `herdr-app check` passes for all eight mods and `layout.switch
  {name: "conductr"}` leaves no `layout.error`.
- The folder-plus button makes a section holding the current space; folding,
  renaming and deleting it work; its spaces survive a restart.
- Dragging a space onto a header, a space, the title and the rule each move
  it as described, and dragging a header reorders the sections.
- Right-clicking a space in no section lists every section and "New
  section…"; one in a section leaves its own out and adds "Remove from
  section"; each row does what it says. With three or more sections it lists
  the two last used and "Move to…", which shows them all and "New section…".
- A space in a repo with a tracked `favicon.svg` shows it in both lists.
- In a fresh space, running Claude and letting it set its title renames the
  space; renaming the space by hand stops that; renaming it to "" resumes it.
- In a space's terminal, `space-pr.sh add <a pull request link>` puts a line
  under that space within a few seconds, first with "…", then its state and
  mark; clicking it opens the link; right-clicking opens a menu whose
  "Untrack" removes it, and "Untrack all" every line of that space.
- A space on a branch with a pull request on GitHub (and `gh` signed in)
  shows it within a few seconds of landing on the branch; untracked, it does
  not come back.
- Cancel during a compacted copy leaves no `claude -p` (or `codex exec`)
  process running.
- With Claude running in a pane, `hc get <terminal>` shows a `claude.resume`
  label; after a reboot the pane runs `claude --resume` on that session.
- `cmd-n`, a message, a model and Start opens a space whose terminal runs the
  agent with that model's flag and gets the message.
- `cmd-n` in one repo's space with another repo's pull request link pasted
  shows the warning; "Start in" switches the folder and the warning goes;
  a link to the space's own repo shows nothing.
- `cmd-t` in a tab running Claude opens a tab running Claude with the same
  model, in the same folder.
- `cmd-shift-a` on a worktree space opens the Remove worktree dialog with
  Cancel and Remove buttons.
