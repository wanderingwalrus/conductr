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

### New agent dialog

![New agent dialog](preview-new-agent.png)

- Pick the agent (the installed ones: Claude Code, Codex, OpenCode, Gemini,
  Antigravity), its model and its effort level, and type the first message.
  The last pick is remembered per agent.
- Open it in a new tab or a new space, in this repo, one of the recent
  folders you started in, or any folder you choose.
- **Wrong-repo warning.** I stuff up the folders a lot in Conductor, so if you add
  a pull request link for a different repo than
  the folder it is about to start in, the dialog warns you. Works with
  GitHub, Bitbucket, GitLab and Azure DevOps links, on any host: it compares
  the link with the folder's git remotes.

- **A done sound.** `sounds/choo-choo-steam.mp3` is a short two-toot steam whistle
  to play when an agent finishes. It is not on by default: see
  [Install](#install).

## Keys

| Key | Does |
| --- | --- |
| `cmd-n` | the New agent dialog |
| `cmd-shift-t` | the New agent dialog, set to a new tab |
| `cmd-t` | a new tab in this tab's folder running the same agent, model and effort |
| `cmd-shift-n` | a new space running the agent, model and effort last picked |
| `cmd-shift-a` | archive the current space |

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

- Built on Herdr App 0.1.18. Three of the mods are copies of Herdr's own
  (`spaces`, `agents`, `worktree`) and do not get Herdr's updates.
- To nest worktree spaces under their main checkout, as Herdr does, set the
  prop on the `spaces` block in `~/.config/herdr-app/layouts/conductr.json`:
  `"content": { "mod": "conductr-spaces", "props": { "nestWorktrees": true } }`.
- `keys.json` uses `cmd`. On Linux and Windows pick other keys.
- PNG and ICO repo icons need macOS (`sips`); elsewhere only SVG icons show.
- It reads `~/.claude/` and `~/.codex/` (for the models on offer) and each
  space's repo (git, and the icon file). No network.

[RECIPE.md](RECIPE.md) has the full detail: every measurement and behaviour,
what each mod is built from, and how to check it works.

## Licence

MIT, except the files derived from Herdr App, which stay under Apache-2.0.
[NOTICE](NOTICE) lists them, and credits
[herdr-workspace-renamer](https://github.com/ryanlewis/herdr-workspace-renamer),
whose naming rules the space names follow.
