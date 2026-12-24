# claude-code-mods

Mods that make Claude Code easier to follow. What Claude tells you stays, the work behind it folds away, and your usage is always in view.

This repository is a Claude Code marketplace: install one mod or both. It is an independent project, not made by or affiliated with Anthropic.

[繁體中文](README.zh-TW.md)

![Claude Code with both mods: the work is one line, "Worked 15s · read 4 files · edited 2 files · ran 2 commands", between what Claude wrote, and the model, effort and usage are under the prompt](docs/images/overview.png)

## The mods

| Mod | What it does |
|---|---|
| [tidy](tidy/README.md) | folds each stretch of tool calls and thinking into one line, and keeps everything Claude writes to you |
| [statusbar](statusbar/README.md) | shows the model, the effort and your usage under the prompt |

### tidy

- one line for each stretch of work: how long it took, and how many files and commands
- a click opens the work, another click folds it
- while Claude works, the line shows the time and the current step
- your messages, and the questions Claude asks you, stay as they are

![The same work after a click: the edits and commands are indented under the line](tidy/docs/expanded.png)

### statusbar

- how full the context is, and your 5-hour, 7-day and Fable usage with the reset times
- the model and the effort, each with a button that opens its menu
- buttons to compact, to continue, to clear the conversation and to empty the prompt box
- a narrow layout for a terminal of less than 85 columns

![The two rows under the prompt: model and effort on the left, then the context, 7-day, 5-hour and Fable usage](statusbar/docs/screenshot.png)

## Install

You need Claude Code 2.1.290 or later. In its prompt, type the line of the mod you want:

```text
/plugin install tidy --marketplace MomoChenisMe/claude-code-mods
/plugin install statusbar --marketplace MomoChenisMe/claude-code-mods
```

The first time, Claude Code asks to add this marketplace: answer `y`. Pick the user scope to have the mod in every project.

tidy draws its lines in Traditional Chinese until you set its language to `en`, on the settings screen at install or later in `/config`.

The buttons and the lines you click need the fullscreen layout: `"tui": "fullscreen"` in `settings.json`.

To update a mod, run `claude plugin update <mod>` and restart Claude Code. To remove it, run `claude plugin uninstall <mod>`.

## Settings

Both are in `/config`.

| Mod | Setting | What it changes |
|---|---|---|
| tidy | Language | the language of its lines: `zh-TW` (default) or `en` |
| statusbar | Usage bars | whether a bar is beside each percentage: on by default |

## What they do not do

- tidy does not change the conversation or what Claude reads. It only changes how the screen is drawn, and `ctrl+o` still opens the full record.
- statusbar uses none of your usage to show it. It reads the numbers with `claude -p /usage`, which does not call a model.
- They do not promise to fit every Claude Code release. The mod API is in early access, so a release can make an update of a mod necessary.

Each mod's page lists its known limits and the versions it was tested on.

## Develop

```sh
claude plugin validate <mod>
claude plugin test <mod>
```

| Part | What it is |
|---|---|
| `<mod>/.claude-plugin/plugin.json` | the name, the version and the settings |
| `<mod>/hooks/` | the code |
| `<mod>/types/` | the types of its state |
| `<mod>/tests/` | the tests |
| `.claude-plugin/marketplace.json` | the list of mods: a new mod needs an entry here |

To try your edits, install from your clone. Claude Code then reads the working tree, and `/reload-plugins` applies an edit:

```sh
claude plugin marketplace add <path to your clone>
claude plugin install <mod>@claude-code-mods
```

Once Claude Code has loaded a mod, its API types are in `<mod>/.claude-plugin/types/` (git ignores them), and `tsc -p <mod>` checks the types.

## License

[MIT](LICENSE)
