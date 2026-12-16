# Conductr

Coming in fresh from Conductor, I wanted a layout for the [Herdr](https://herdr.dev) app that's set up for the way
I used Conductor: one space per piece of work, grouped into named
sections, each space named after what its agent is doing, and a dialog on
`cmd-n` that starts an agent with a first message straight away, a model and an effort
level.

![Conductr](preview.png)


## What it adds

- **Sections in the Spaces list.** Group spaces under named headers. Drag a
  space onto a header to file it, drag headers to reorder them, click one to
  fold it. You can have sections above or below the free spaces. 
  Right-click a space to move it to a section from its menu.
  Right-click a header to have its spaces order themselves by agent: the
  ones that need you on top, then whichever changed last, each sliding to
  its place. The spaces in no section start out that way; right-click
  "Spaces" for "As dragged".
- **Pull requests under each space.** A space lists its branch's pull
  request and any its agents add: number, open / draft / merged / closed, and one mark for
  the worst thing still in the way (✗ CI failing, ○ nobody has looked, 💬 3
  comments to answer, ↻ waiting on approval, ✓ ready). Click one to open it,
  right-click to stop tracking it, or all of the space's. `cmd-p` finds one
  by number, title or author. See [Pull request lines](#pull-request-lines).
- **Agent status on the space.** A space's row ends in a spinner while an
  agent in it works, a "!" when one needs you and a dot when one is done.
- **Repo icons.** A space's tile shows its repo's own icon (a favicon, an app
  icon or a logo found in the repo), otherwise the first letter of the name. Same for agents.
- **Space names that follow the work.** Space gets renamed with 
  Claude session's name or terminal title. A name you give a space yourself
  is untouched.
- **Worktrees stand alone.** A worktree space is a space like any other: it
  stays where you drag it and shows its branch. To nest worktrees under their
  main checkout again, as Herdr does, see [Good to know](#good-to-know).
- **Archive.** `cmd-shift-a` closes the current space; a worktree
  goes through Herdr's Remove worktree dialog. It doesn't really archive though, in that it's not recoverable like Conductor. 
  A worktree lock a finished Claude session left behind no longer blocks
  the removal.
- **Claude sessions come back after a reboot.** Herdr gives your panes back
  as plain shells. Each one that was running Claude gets `claude --resume`
  typed into it, with the flags it was started with.

### New agent dialog

![New agent dialog](preview-new-agent.png)

- Pick the agent (the installed ones: Claude Code, Codex, OpenCode, Gemini,
  Antigravity), its model and its effort level, and type the first message.
  The last pick is remembered per agent.
- Open it in a new tab or a new space, in this repo, one of the recent
  folders you started in, or any folder you choose.
- **Copy context** into a new tab from the tab you're in: *full* forks its Claude or Codex
  conversation into the new agent (same agent only), *compacted* has a
  hidden copy of it write a handoff that any agent starts with. The old tab
  is never touched.
- **Wrong-repo warning.** I stuff up the folders a lot in Conductor, so if you add
  a pull request link for a different repo than
  the folder it is about to start in, the dialog warns you. Works with
  GitHub, Bitbucket, GitLab and Azure DevOps links, on any host: it compares
  the link with the folder's git remotes.

- **A done sound.** `sounds/choo-choo-steam.mp3` is a short two-toot steam whistle
  to play when an agent finishes. It is not on by default: see
  [Install](#install).

### Pull request lines

A space on a branch that has a pull request on GitHub shows it without
being asked: the branch is looked up through `gh` when the space lands on it
and every five minutes after. One you untrack stays off. (`main`, `master`
and Bitbucket branches aren't looked up; `"props": { "branchPrs": false }` on
the layout's spaces block (`conductr-side`, `"part": "spaces"`) turns the
lookup off.)

Any other pull request (one in another repo, one being reviewed) is added
by the agent itself, from its own terminal:

```sh
~/.config/herdr-app/mods/conductr-side/space-pr.sh add https://github.com/you/repo/pull/12
~/.config/herdr-app/mods/conductr-side/space-pr.sh add    # this branch's pull request
```

So tell your agents to, once, in `~/.claude/CLAUDE.md`, `~/.codex/AGENTS.md`
or wherever yours reads its instructions:

```
When HC_TERMINAL_ID is set, run
`~/.config/herdr-app/mods/conductr-side/space-pr.sh add <PR url>` right after
you open a pull request or start work on an existing one.
```

Right-click a line for its menu: **Untrack #12**, **Untrack merged /
closed** when the space has some, or **Untrack all** of the space's.

Status comes from GitHub through [`gh`](https://cli.github.com), which has to
be installed and signed in (`gh auth login`); every account `gh` knows is
tried, so work and personal repos both show. For Bitbucket, GitLab or a
GitHub Enterprise host, point the list at a command of your own:
[RECIPE.md](RECIPE.md) has the format.

## Keys

| Key | Does |
| --- | --- |
| `cmd-n` | the New agent dialog |
| `cmd-shift-t` | the New agent dialog, set to a new tab |
| `cmd-t` | a new tab in this tab's folder running the same agent, model and effort |
| `cmd-shift-n` | a new space running the agent, model and effort last picked |
| `cmd-shift-a` | archive the current space |
| `cmd-p` | Herdr's "Go to…" picker, which also finds pull requests by number, title or author |

## Install

Install [Herdr](https://herdr.dev/download/), then ask the agent in any Herdr
terminal:

```
Add the Herdr layout at github.com/wanderingwalrus/conductr
```

Or copy it yourself from a clone of this repo:

```sh
git clone https://github.com/wanderingwalrus/conductr.git
cd conductr
cp -R mods/* ~/.config/herdr-app/mods/
cp layouts/conductr.json ~/.config/herdr-app/layouts/
herdr-app do layout.switch --name conductr
```

Then add the bindings in this repo's `keys.json` to
`~/.config/herdr-app/keys.json`. Herdr's own layout stays one layout switch
away.

For the done sound, copy `sounds/choo-choo-steam.mp3` into
`~/.config/herdr-app/sounds/` and name it in `~/.config/herdr-app/settings.json`:

```json
"sounds": { "enabled": true, "done": "sounds/choo-choo-steam.mp3" }
```

## Good to know

- Built on Herdr App 0.1.21, and needs 0.1.19 or newer. Three of the mods are
  copies of Herdr's own (`sheet-side`, the sidebar, `worktree` and `picker`) and do
  not get Herdr's updates.
- Settings › Look has Conductr's own choices while its layout is in use:
  what a space's row ends in (the time, or ahead and behind), the pull
  request lines and how many show, and whether worktree spaces sit under
  their main checkout, as Herdr's do.
- `keys.json` uses `cmd`. On Linux and Windows pick other keys.
- PNG and ICO repo icons need macOS (`sips`); elsewhere only SVG icons show.
- It reads `~/.claude/` and `~/.codex/` (for the models on offer and the
  running sessions) and each space's repo (git, and the icon file). The only
  thing that goes on the network is `gh`, asking GitHub about the pull
  requests you track, every two minutes while any are open.
- Resuming Claude after a reboot types a `cd … && claude --resume …` line
  into the shell, so it expects a shell that reads that (sh, bash, zsh,
  fish). To turn it off, take the `conductr-resume` block out of
  `~/.config/herdr-app/layouts/conductr.json`.

[RECIPE.md](RECIPE.md) has the full detail: every measurement and behaviour,
what each mod is built from, and how to check it works.

## What's new

**15 December 2026**

- Someone else's pull request shows where you stand as its reviewer: an
  eye (yours to review), `💬n` (your threads wait on the author), `↩`
  (answered: yours to look at again), `✓` (you approved), or just its
  state, dim, when you aren't reviewing it. The dot now also marks `↩`.

**9 December 2026**

- The spaces in no section are ordered by agent unless you choose "As
  dragged" (right-click "Spaces"). Named sections stay as dragged.
- Archiving a worktree no longer keeps you waiting: the dialog closes as
  soon as the space does and the folder is removed behind it. You're told
  only if it couldn't be.
- Find a pull request from the picker (`cmd-p`): type its number, a word
  of its title or its author. Enter goes to its space, cmd-enter opens it
  in the browser. It is a new mod, `conductr-picker`: copy `mods/` again
  and add the `cmd-p` line from `keys.json` to yours.
- A pull request line's menu has "Untrack merged / closed".
- A space with an agent still working shows the spinner, even when
  another of its agents has finished. The dot waits until all have stopped.
- Checked against Herdr 0.1.21: the dot on the Settings button also shows
  for an update that is available but not downloaded.

**8 December 2026**

- A section can order its spaces by agent (right-click its header): the
  ones that need you first, then the latest to change. The spaces in no
  section have a "Spaces" header, and can be sorted too.
- The space menu has Herdr's colour picker, and "Move to…" opens in place.
- Pull request lines tell yours from other people's: your numbers are
  bright, theirs name the author, an eye marks one you're asked to review,
  and a dot marks one waiting on you.

**5 December 2026**

- Rebuilt on Herdr 0.1.20's new look: tab, header and program as one
  surface. The spaces and agents lists are now one mod, `conductr-side`, so
  `space-pr.sh` is at `mods/conductr-side/space-pr.sh` and the shortcuts are
  `conductr-side.<command>`: change your agents' instructions and your
  `keys.json` to match.
- A space's row ends in how long its agents have been working, waiting or
  done ("12m"), in place of the ahead and behind counts.
- Conductr's own options under Settings › Look.

**1 December 2026**

- Pull request lines under each space: its branch's own,
  found through `gh`, and any an agent adds with `space-pr.sh`. Right-click
  one to untrack it or all of them.
- A space's row shows its agents' status: working, needs you, done.
- A space's right-click menu moves it to a section, out of one, or into a
  new one (`conductr-space-menu`, a new mod).
- New agent dialog: **Copy context** from the tab you're in, full or as a
  compacted handoff (Cancel stops the hidden copy writing it); agent icons on the agent chips and each folder's space
  tile in the folder list.
- Claude sessions are resumed after a reboot (`conductr-resume`, a new mod).
- Remove worktree: a lock left by a Claude session that has ended is
  cleared; any other lock offers to close the space and keep the worktree.
  The dialog's buttons show their labels again.

Updating from the first release: copy `mods/` and `layouts/conductr.json`
again (the layout gained a block, and there are two new mods), then switch
layouts once. `keys.json` is unchanged.

**27 November 2026**

- First release: sections, repo icons, space names that follow the work,
  the New agent dialog, archive, and the done sound.

## Licence

MIT, except the files derived from Herdr App, which stay under Apache-2.0.
[NOTICE](NOTICE) lists them, and credits
[herdr-workspace-renamer](https://github.com/ryanlewis/herdr-workspace-renamer),
whose naming rules the space names follow.
