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

## How it behaves

Agent status is shown exactly as Herdr's `spaces` and `agents` mods show it;
nothing here changes it.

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
- A worktree space is left where it is dragged, drawn as an ordinary space,
  and after its name comes only its branch: its tile stands for the repo.
  With `"props": { "nestWorktrees": true }` on the `spaces` block it is moved
  under its main checkout's, as Herdr does, and stays in that checkout's
  section.
- Drag a header onto another header: the sections reorder, with a 2px accent
  line showing which side it lands. Onto the title ("To the top"): first.
  Onto the rule: just below the loose spaces.
- Empty sections show on this computer only, as somewhere to drag into.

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
beside its key hint. Remove is in the `blocked` color.

## Built from

- `layouts/conductr.json`: Herdr's `main` layout (0.1.18). The `spaces` block
  shows `conductr-spaces`, the `agents` block `conductr-agents`, and a block
  of 0px in the sidebar column runs `conductr-renamer`. Shipped mods it still
  uses: `workspace-chrome`, `tabs`, `pane`, `files`, `changes`,
  `workspace-status`, `menu`.
- `mods/conductr-spaces`: Herdr's `spaces` mod, `main.js` changed only on
  lines ending `// +sections`, `// +icons`, `// +shortcuts` or `// +loose`. Added:
  `sections-view.js` (headers, the rule, drag targets), `tile.js`, `worktrees.js`,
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
- `mods/conductr-renamer`: `plan.js` decides the renames; `main.js` reads
  `hc get <terminal> --json` for Claude's process id and
  `~/.claude/sessions/<pid>.json` for its session name.
- Each mod's `lib/` holds its own copy of code two mods use: a mod can only
  import from its own folder.
- Shared state: `space.sections` (`{ list: [{ id, name } | { id: "loose" }],
  of: { spaceId: sectionId }, folded: [id] }`), `space.icons` and
  `space.dirs` (by folder), `new-agent.last` (`{ agent, model, effort }`),
  and Herdr's own `space.colors`.
- Commands: `space.new`, `space.close`, `space.move`, `space.select`,
  `space.rename`, `tab.new`. Programs: `git`, `sh`, `sips`, `hc`,
  `opencode`, `agy`, and on macOS `defaults` (to open the folder picker where the
  dialog is pointing).

## Watch out

- The three cloned mods do not get Herdr's updates. They were cloned at
  0.1.18; on a much newer Herdr, rebuild them from its shipped mods and put
  the tagged lines back.
- The mods name each other (`conductr-section`, `conductr-worktree`,
  `conductr-new-agent`, and the `mods/conductr-agents/` path of the icon
  script). Renaming one means changing those too.
- A mod command reaches only a mod on screen, which is why the shortcuts live
  in the Spaces list rather than in the dialog.
- Space names follow Claude only; other agents' spaces keep Herdr's names.
- Models and recent folders are read from this computer, also when the shown
  space is on another machine. Recent folders are kept for local spaces only.
- PNG and ICO icons need macOS (`sips`); elsewhere only SVG icons show.
  Spaces on other machines always show a letter.
- `keys.json` uses `cmd`. On Linux and Windows pick other keys; `ctrl-t` and
  `ctrl-n` belong to the shell.
- Reads outside its own folder: `~/.claude/`, `~/.codex/`, and each space's
  repo (git, and the icon file). With a pull request link in the message, also
  the git remotes of the folders beside the recent and open ones. No network.

## Done when

- `herdr-app check` passes for all six mods and `layout.switch
  {name: "conductr"}` leaves no `layout.error`.
- The folder-plus button makes a section holding the current space; folding,
  renaming and deleting it work; its spaces survive a restart.
- Dragging a space onto a header, a space, the title and the rule each move
  it as described, and dragging a header reorders the sections.
- A space in a repo with a tracked `favicon.svg` shows it in both lists.
- In a fresh space, running Claude and letting it set its title renames the
  space; renaming the space by hand stops that; renaming it to "" resumes it.
- `cmd-n`, a message, a model and Start opens a space whose terminal runs the
  agent with that model's flag and gets the message.
- `cmd-n` in one repo's space with another repo's pull request link pasted
  shows the warning; "Start in" switches the folder and the warning goes;
  a link to the space's own repo shows nothing.
- `cmd-t` in a tab running Claude opens a tab running Claude with the same
  model, in the same folder.
- `cmd-shift-a` on a worktree space opens the Remove worktree dialog with
  Cancel and Remove buttons.
