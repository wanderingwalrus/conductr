# Conductr

Herdr's main window, set up for the way Conductor users work: one Space per
piece of work, grouped into named sections, each Space named after what its
agent is doing and marked with its repo's own icon, and a dialog on `cmd-n`
that starts an agent with a first message, a model and an effort level.

![Conductr](preview.png)

## What you see

Herdr's `main` layout as of 0.1.19, with the same regions and sizes: a 268px
sidebar (a 46px top row with the fold button, the Spaces list under a search
field, the Agents list, a 32px footer with the machine menu and Settings) and
the work area (a 46px tab bar whose active tab joins the sheet below it: the
shown tab's panes, each under a 32px header naming its program, folder and
branch, and Files or Changes beside them when open). There is no status bar.
The sidebar button folds the sidebar to a rail; it is never hidden, because
the shortcuts are answered by the spaces list. Four things differ.

**Spaces list.** A 30px title row: "Spaces", a folder-plus button (new
section) and a plus button (new space). Below it the spaces, in sections:

- A section header is 26px: a chevron, the section's name in 11px medium dim
  text, and the number of spaces in it, or "empty".
- A space row is 30px (28px for a nested worktree, indented under its main
  checkout with a branch glyph): an 18px rounded tile, the space's name, then in dim
  11.5px text its repo and branch where they add something.
- A space with agents ends its row in how long they have been as they are,
  as the agents list writes it (`<1m`, `12m`, `3h`, `2d`), then their
  status drawn as that list draws it: a 12px spinner while one works, a 14px
  "!" badge when one needs you, a 7px filled dot when one is done. One
  status speaks for the space: needs you, then working, then done (Herdr puts
  done first; here a finished agent never hides one still at work). It is
  worked out from `agents()`, not the space's own `status`. The time is
  that status's: where agents need you, the one that has waited longest;
  otherwise the one that changed last. An idle space shows the time alone; a
  space with no agents, nothing. The time is the core's own
  (`agents()[].since`), so it is right after a restart, and it is drawn again
  every 30 seconds while the window shows.
- With "Space rows end in: Ahead and behind" (see Settings below) the row
  ends in `↑n` `↓n` instead, as Herdr's does, and the status takes their place
  while there is one.
- Under a space's row, one 18px line for each pull request tracked on it,
  in dim 11px text starting under the name: `#12`, its state (open in
  green, draft dim, merged in the accent color, closed in red), one mark for
  the stage it is at, "conflicts" in red when it has them, then its title
  (a leading `[KEY-123]` dropped). The first five show (three, eight or all:
  see Settings below), then "+N more",
  which opens the rest ("fewer" closes it). Merged and closed lines are at
  0.6 opacity. Hover shows the title, the link and what the mark means.
- The tile is filled with the space's color. Inside it is the repo's own icon
  at 14px when the repo has one, else the first letter of the repo's name
  (else the folder's; `~` at home) in bold white.
- Spaces in no section come where the person put them among the sections,
  last by default. Once there is a section they have a header of their own,
  "Spaces", drawn as the others (it folds; it can't be dragged, renamed or
  deleted). A section sorted by agent shows a 11px clock before its count.
- Narrower than 160px the list is a rail: numbered cells, and a short rule in
  place of each section header.

**Agents list.** Herdr's own. In the priority view and for pinned agents,
where Herdr's row names the agent's space, the row shows the space's tile
instead (hover says the name), and the agent's own label takes the room.
A row's time is the core's own, the one the spaces list shows.

**Settings › Look.** The layout declares its own options, shown in its card
while it is in use and saved in `settings.json` under `layouts.<layout name>`:

- "Space rows end in": "Time since" (default) or "Ahead and behind"
  (`row_end`: `age`, `counts`).
- "Pull request lines": a switch, on by default (`pr_lines`). Off, tracked
  pull requests stay tracked and are asked about; only the lines go.
- "Pull requests shown": 3, 5 (default), 8 or All (`pr_lines_shown`).
  Changing it shuts every space opened with "+N more".
- "Worktrees under their checkout": a switch, off by default
  (`nest_worktrees`).
- Herdr's own "Pane gaps" and "Helpers", unchanged, and its "Space marks"
  as "Tile" (default: the tiles described above) or "Color dot" (Herdr's
  9px dot, or the name's leading emoji). Herdr's "Sidebar button" is left
  out.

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
  with Delete and Save, and an "Order" choice: "As dragged" (a section's
  default) or "By agent" (the default for the spaces in no section). Deleting a section puts its spaces back in none. Right-click
  the "Spaces" header (or the "Spaces" title, which is all there is before
  the first section) for the dialog with only the order.
- "By agent" draws a section's spaces by what their agents last did: first
  the ones with an agent that needs you, so they never sink under newer
  news; then by the latest change of any agent in the space, newest first;
  then the ones with no agents, as dragged. A worktree drawn under its
  checkout moves with it, and counts for it. Ties keep the order dragged.
  When the order changes each row slides to its new place (280ms, ease-out,
  natively). While the pointer is on a sorted row, and for 700ms after it
  leaves, the order holds, so a row never moves from under a click; a new
  space joins the end until then. The order dragged is kept underneath and
  comes back with "As dragged"; Herdr's own order of spaces (what cmd-1…9
  and next/previous space go by) is the order dragged, not the one shown.
- Drag a space onto a header: it moves into that section. Onto another space:
  it goes beside that space and into its section. Onto the "Spaces" title
  (which then reads "Out of its section") or onto the "Spaces" header over
  the loose spaces: out of its section.
- Right-click a space for its menu (a 240px popup): Rename, the worktree
  rows Herdr's menu has (in a git repo), then under a rule "Move to ‹name›"
  for every section but the one it is in, "Remove from section" when it is
  in one, and "New section…", which opens the dialog with that space going
  into it; then under a rule "Color", and under another Close. ↑/↓ move,
  Enter runs, Esc closes. "Color" opens a row of six swatches under it, as
  in Herdr's menu (the space's own ticked): click one, or ←/→ then Enter,
  and the space's tile or dot takes it. Esc shuts the swatches first.
  With more than two sections in all (above and below the loose spaces),
  two are listed: the sections spaces were last put in (by this menu, a
  drag or the dialog), newest first, filled up with the first drawn that
  are not its own. Under them "Move to…" opens the rest under itself, as
  "Color" does its swatches (a chevron turns from › to ⌄): every other
  section by name alone, set in (its own with a check in place of the
  folder), then "New section…", which is then not on the first rows. → and
  ← open and shut it too, and Esc shuts it before the menu.
  For a worktree nested under its main checkout the section rows move the
  checkout and name it, cut to 16 characters: `Move "‹checkout›" to ‹name›`,
  in a 320px popup.
- A worktree space is left where it is dragged, drawn as an ordinary space,
  and after its name comes only its branch: its tile stands for the repo.
  With "Worktrees under their checkout" on in Settings › Look (or, as before
  that switch, `"props": { "nestWorktrees": true }` on the spaces block) it
  is moved under its main checkout's, as Herdr does, and stays in that
  checkout's section.
- Drag a header onto another header: the sections reorder, with a 2px accent
  line showing which side it lands. Onto the title ("To the top"): first.
  Onto the "Spaces" header: just below the loose spaces.
- Empty sections show on this computer only, as somewhere to drag into.

**Pull request lines**

- A pull request is tracked on a space by a terminal in it:
  `mods/conductr-side/space-pr.sh add <url | owner/repo#n>...` (`rm` takes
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
- Lines tell your own pull requests from other people's (ones you review,
  or just follow). Yours: the number in the text color. Someone else's: a dim number, then `@author` (a full name
  is cut to its first word, anything to 10 characters). "You" is the
  account `gh` asked as (or whoever the `prStatus` command says). A source
  that doesn't say draws every line as before: no author.
- Someone else's open or draft pull request shows where you stand as its
  reviewer, in place of the state word and the stage:
  - an eye in the state's color: you are asked to review it and have said
    nothing yet;
  - `💬n`, dim: n open threads you started that the author hasn't spoken
    last in (theirs to answer);
  - `↩` in yellow: you have reviewed or started a thread, none of yours
    waits, and you haven't approved, or you are asked again (yours to look
    at again);
  - `✓` in green, the line faded: your latest review approves it;
  - the state word, dim: you aren't asked and have said nothing. A request
    to a team you are in counts as not asked.
  A red `✗` follows the first three while a check is failing. Conflicts,
  the state and the author's own stage are in the tooltip. On GitHub "said"
  is a review or a review thread, not a plain comment; on Bitbucket, which
  keeps a reviewer listed, any comment of yours, an approval or a request
  for changes.
- A 4px dot before the number says the pull request waits on you: you are
  asked to review it or your comments on it are answered (the eye and `↩`
  above), or it is yours, open or draft, and a check is
  failing, it has conflicts, changes were asked for, a thread is
  unanswered, or it is approved and ready to merge. Waiting on reviewers
  or in the merge queue shows no dot.
- Your open ones come first, then open ones you are reviewing (eye, `↩`,
  then `💬n`), then the rest with yours first, ones you approved before
  ones you aren't reviewing. Within each, open first, then draft,
  merged, closed; within a state by stage, worst first; then the one
  changed last.
- The stage is the worst thing still in an open PR's way, one of: `✗` a
  check is failing; `○` nobody but the author (and bots) has reviewed or
  commented; `💬n` n open threads someone else started that the author
  hasn't answered last; `↻` nobody has approved; `✓` approved and answered;
  `✓ queued` in the merge queue (only failing checks outrank that).
- Click a line to open the pull request in the browser (`open`, else
  `xdg-open`). Right-click for its menu (a 250px popup,
  `conductr-space-menu`): "Untrack #n", "Untrack merged / closed (n)" when
  the space has some that are and some that aren't (and it wouldn't just
  repeat "Untrack #n"), and with more than one line on the space "Untrack
  all n". Each says in a notification how to add one back.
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
  false, "conflicts": false, "updated": "2026-12-01T10:00:00Z", "author":
  "sam", "mine": false, "reviewing": true, "myReview": "todo" | "waiting" |
  "answered" | "approved" | "none", "myThreads": 0 }` (`mine`: whoever runs
  the command wrote it; `reviewing`: they are asked to review it;
  `myReview`: where they stand as its reviewer, as above; `myThreads`: the
  n of `💬n`; all may be left out, and without `myReview` a line shows the
  eye when `reviewing` and is otherwise drawn like your own). This is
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
| `cmd-p` | the picker (Herdr's "Go to…"), which here also finds pull requests |

The worktree dialog is Herdr's, with Cancel and Create / Remove buttons added
beside its key hint. Remove is in the `blocked` color. A worktree Claude Code
locked (`claude session … (pid N start …)`) is unlocked and removed once the
space is closed and that process is gone (`lib/worktree-lock.js`: `env LC_ALL=C TZ=UTC
ps -p N -o lstart=` prints nothing, or a start time more than 2 seconds from
the lock's; a date it can't read counts as still running). If that session still
runs, the space is closed and a notification says the worktree was kept. Any
other lock shows its reason and turns Remove into Close space, which closes
the space and keeps the worktree.

Remove doesn't keep you waiting. The dialog checks the worktree (changes,
submodules, locks), closes the space and is gone; the rest is done by the
spaces list, which is always there. The dialog adds the removal to the shared
state `worktree.removals` and runs `conductr-side.remove-worktrees`
(`conductr-worktree/background.js`); the spaces list empties the list and,
for each one (`conductr-side/removals.js`), waits up to 30 seconds for the
space's terminals to stop, checks and clears a Claude lock, and runs
`git worktree remove` (10 minutes at most). Nothing shows when it goes well.
One that can't be removed posts a notification, "Worktree <folder> wasn't
removed", with git's reason. Removals still listed when the app starts are
done then. If the removal can't be handed on, the dialog does it itself, as
Herdr's does.

## Built from

- `layouts/conductr.json`: Herdr's `main` layout (0.1.21). The four sidebar
  blocks show `conductr-side` where Herdr's show `sheet-side` (props
  `{ part: "top" | "spaces" | "agents" | "foot" }`), a block of 0px in the
  sidebar column runs `conductr-renamer`, and another `conductr-resume`.
  Its `preview` is `mods/conductr-side/preview.svg`: Herdr's picture with the
  sidebar redrawn as sections, tiles and pull request lines.
  Its `options` are Herdr's without "Sidebar button", "Space marks" relabelled
  and defaulting to `letter`, and the four of Conductr's own above. Shipped
  mods it still uses: `sheet-tabs`, `sheet-pane`, `files`, `changes`,
  `new-menu`, `agents` (only its sort popup), `workspace-chrome` (its icons),
  `menu` (for tabs, panes and the empty area; a space's menu is
  `conductr-space-menu`).
- `mods/conductr-side`: Herdr's `sheet-side` mod: the whole sidebar, one
  copy per part. Its five files are Herdr's, changed only on lines ending in
  a `// +tag`: `spaces.js` (`+sections`, `+icons`, `+shortcuts`, `+loose`,
  `+status`, `+prs`), `agents.js` (`+icons`, `+status`), `main.js`
  (`+sections`, `+icons`); `menus.js` and `sidebar.js` are untouched. Added:
  `sections-view.js` (headers, drag targets, sorted sections), `activity-model.js` (the order by agent), `tile.js`, `worktrees.js`,
  `status.js` (the time and the agent status mark; which agents' time counts
  and how it is written is `status-model.js`), `options-model.js` (the
  layout's options as the list reads them), `prs.js` (the pull request lines; how
  an answer reads is `prs-model.js`, what a link is and how the stored lists
  change `lib/pr-list.js`, GitHub's answer
  `prs-github.js`), `space-pr.sh`,
  `shortcuts.js` (a `nextCommand()` loop for `archive`, `same-agent`,
  `new-space`, `new-agent-tab`), `icons.js` (the agents list's tiles), and
  `space-icon.sh`, which `exec` runs once
  per folder per start. It picks an icon from the repo's tracked files
  (`app/icon.png`, an apple touch icon, a sized icon, an iOS app icon, a
  favicon, a logo) and copies it into `mods/conductr-side/space-icons/`:
  an SVG as it is, anything else as a 64px PNG with `sips`.
- `mods/conductr-picker`: Herdr's `picker` mod (0.1.21), changed on lines
  ending `// +prs`. Added: `prs.js`. What is typed also finds the pull
  requests tracked on each space: digits (with or without "#") anywhere in a
  number, anything else anywhere in "#number title author state"
  (`lib/pr-search.js` `matchPrs`). A space with a match shows under its
  header a 32px row for each: number (bright when yours, dim with `@author`
  when not), state in its color, title, and on the chosen row "↵ space · ⌘↵
  open". Enter or a click goes to the space; cmd-enter or ctrl+o opens the
  pull request in the browser. Nothing typed shows Herdr's picker as it is.
  It reads `space.prs` and `space.prs.found`, which the spaces list writes
  whenever its answers change.
- `mods/conductr-worktree`: Herdr's `worktree` mod (0.1.21), changed on lines
  ending `// +buttons`, `// +lock` or `// +background`. Added: `buttons.js`,
  `background.js`.
- `mods/conductr-section`: the section dialog. props `{ section }` to edit
  one, `{ space }` for a new one holding that space.
- `mods/conductr-space-menu`: a space's right-click menu, from the Space
  part of Herdr's `menu` mod. props `{ target: { id }, main }`: the space
  clicked, and the main checkout's space when it is a worktree nested under
  one. The worktree rows open `conductr-worktree`. Which section rows show
  is `moveChoices` in `lib/sections.js`. With `pr` (a pull request link) in
  its props it is that line's menu instead; how the lists change is
  `lib/pr-list.js`, which `conductr-side` shares. The Color row writes
  Herdr's `space.colors` (`withColor` in `lib/space-tile.js`).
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
  `space.prs.found` (`[{ ref, number, title, state, author, mine }]`: what
  the lines know of each pull request found, for the picker),
  `worktree.removals` (worktrees waiting to be removed),
  and Herdr's own `space.colors`. Terminal labels: `prs.add`, `prs.rm`,
  `claude.resume`.
- Commands: `space.new`, `space.close`, `space.move`, `space.select`,
  `space.rename`, `tab.new`. Programs: `git`, `sh`, `sips`, `hc`, `ps`,
  `gh` (pull request lines), `sqlite3` (finding a Codex tab's conversation),
  `open` or `xdg-open`, `opencode`, `agy`, and on macOS `defaults` (to open the folder picker where the
  dialog is pointing).

## Watch out

- A sorted section's rows are placed by hand (`sections-view.js` `sorted`):
  each at a `top` worked out from the row heights (30px, 28px for a nested
  worktree, plus its pull request lines), with `transition("top")` doing the
  slide. If spaces.js or prs.js change a row's height, change `ROW`,
  `TREE_ROW` and `prHeight` with it, or sorted rows overlap.

- The three cloned mods do not get Herdr's updates. They were cloned at
  0.1.21; on a much newer Herdr, rebuild them from its shipped mods and put
  the tagged lines back. It needs Herdr App 0.1.19 or newer (layout options,
  `agents()[].since`).
- The mods name each other (`conductr-section`, `conductr-worktree`,
  `conductr-space-menu`,
  `conductr-new-agent`, and the `mods/conductr-side/` path of the icon
  script; agents' instructions name `mods/conductr-side/space-pr.sh`, and
  `keys.json` the `conductr-side.<command>` shortcuts). Renaming one means changing those too.
- A mod command reaches only a mod on screen, which is why the shortcuts live
  in the spaces list rather than in the dialog.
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
- Dragging a space onto a header, a space, the title and the "Spaces" header each move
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
