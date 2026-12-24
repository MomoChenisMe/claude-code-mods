# tidy: fold away Claude Code's work in progress

[繁體中文](README.zh-TW.md)

Everything that Claude writes to you stays. The tool calls and the thinking between those texts fold, one line for each stretch of work, and each line opens on a click. The labels are in Traditional Chinese by default; set `language` to `en` for the English labels on this page (see [Settings](#settings)).

## Features

### 1. The work folds into one line

Every text that Claude writes stays in the conversation. Between two texts, the tool calls and results, the thinking that the screen shows and the messages that arrive while Claude works fold into one `› Worked Ns` line for each stretch.

![tidy screenshot: Claude writes its plan first, the work after it folds into the line "› Worked 15s · read 4 files · edited 2 files · ran 2 commands", and the answer stays below; each text starts with ✻](docs/collapsed.png)

- **Your message**: keeps Claude Code's own grey style. tidy does not change it.
- **Claude's texts**: the leading dot becomes a bold orange `✻`, and wrapped lines indent two cells to align. When Claude writes a note before it starts to work, the note stays too.
- The time of each stretch counts from the text before it to the text after it. After the time, the line says what the stretch did: `› Worked 1m 23s · read 5 files · edited 2 files · ran 3 commands`. Reads and edits count different files; the others count calls. When a tool fails, the number of errors comes after the time.
- **When Claude asks you something** (AskUserQuestion, or ExitPlanMode to approve a plan): the question stays in the conversation and does not fold into a stretch. The time of the next stretch starts after your answer.
- **A message that you send while Claude works** stays in the conversation and splits the work into two stretches, before and after it.
- The `Worked for …` line at the end of each turn is hidden, because the time is already on the folded lines. The line `Waiting for 1 background agent to finish` stays while a background subagent still runs.

### 2. Open the work

Click `›` and it turns into `⌄`. That stretch of work shows as Claude Code draws it, indented two cells under the line. Click again to fold it. Each stretch opens and folds on its own.

![tidy screenshot: after a click, the edits and commands are indented under the "⌄ Worked 15s" line](docs/expanded.png)

When the opened work is long and you scroll so far that the `⌄ Worked` line is out of view, a `⌄ Worked Ns · ⌃ Collapse` row shows above the prompt. Press `⌃ Collapse` to fold that stretch and scroll back to its line, so you do not have to scroll back yourself. When the line is in view again, the row goes away.

![tidy screenshot: in the middle of the opened work, the row "⌄ Worked 15s · ⌃ Collapse" shows above the prompt](docs/sticky.png)

### 3. The elapsed time and the current step while Claude works

While Claude works, the stretch in progress reads `› Working Ns · <current step>`:

![tidy screenshot: while Claude works, the line reads "Working 3s · Run: npm test"](docs/working.png)

- The time counts from the start of the stretch (after the text, your message or your answer before it; the first stretch starts with the turn) and changes every second. When the stretch ends, the line changes to `› Worked Ns`.
- While a tool runs, the line names the tool and its argument, for example `Run: Run the tests` or `Read register.tsx`. With several tools at once it adds "and n more".
- After a tool finishes, the line keeps the latest step until the next tool starts or the model writes new thinking (it then shows the first sentence of that thinking).
- A long line is cut to fit one row.

### 4. Subagent report cards

A subagent report that arrives after the answer starts a new turn, so it stays in the conversation as a one-row card: the type, the task description, and the status and time from the finish notice.

![tidy screenshot: a subagent report drawn as the one-row card "◆ Explore · Map the footer code · completed 4s › Report"](docs/card.png)

Click the row to show the full report under it, indented two cells; Claude Code gives the opened message a light grey background. Click again to fold it. When the subagent failed or was stopped, the `◆` and the status are red.

![tidy screenshot: after a click, the full report is indented two cells under the card](docs/report.png)

Cards show in auto mode, where a subagent sends its report to the conversation as a message of its own. In the other permission modes, and for a `fork` subagent, the report reaches Claude inside the finish notice, so there is no card: the notice folds away (see below) and Claude's next answer tells you the result.

### 5. Other rows that fold away

- The `(ctrl+b to run in background)` hint under a running command.
- A subagent report (`Message from @…`) that arrives while Claude works. It folds into the stretch of work at that time.
- The notice that a background task finished (`Agent "…" finished`, `Background command "…" completed`). One that arrives while Claude works folds into the stretch at that time. One that arrives after the answer folds into the stretch that started the task.

## Requirements

- Claude Code 2.1.290 or later (tested with 2.1.291, 2.1.292, 2.1.354, 2.1.357 and 2.1.358). The mod API is in early access, so this mod may need an update when Claude Code changes.
- Clicking `›` needs Claude Code's fullscreen layout (`"tui": "fullscreen"` in settings.json). Without it the work still folds, but the click does nothing.

## Install

Type this in the Claude Code prompt:

```
/plugin install tidy --marketplace MomoChenisMe/claude-code-mods
```

The first time, Claude Code asks whether to add the `github:MomoChenisMe/claude-code-mods` marketplace. Answer `y`, and pick the user scope so every project loads it.

To stop using it, disable tidy in `/plugin`. The screen goes back to how Claude Code draws it.

## Settings

- **language** (`zh-TW` by default): the language of the folded lines, the cards and the fold button. Set it to `en` for English. Change it as tidy's Language in `/config`, or on the settings screen at install.

## Known limits

- tidy only folds the conversation after it loads. Rows that were on screen before it loaded stay as they were.
- After `--resume`, `/resume` and `/branch`, the latest 100 turns stay folded (fewer when the turns are very long). For this, tidy keeps a short record of each turn in the transcript file: row ids, times and fingerprints of file paths. The record has no content and does not go to the model. Conversations from before 0.5.0 have no such record and stay as they were. Subagent report cards go back to Claude Code's own look.
- Permission prompts, question dialogs and slash command output show as usual.
- When Claude starts several subagents at once, Claude Code draws them as one `N background agents launched` row. A mod cannot draw over that row, so it stays. For such a stretch, the `›` line shows above the text that comes next.
- The `※ recap:` summary that shows when you come back after some time is also drawn by Claude Code itself and stays. To turn it off, use `/config`.
- tidy changes the drawing only: the transcript and what the model reads stay the same. The full record that `ctrl+o` opens still lists every tool call and result, with one exception: if you opened a row inside a stretch (for example a cut output) and then folded that stretch, it is folded in the full record too. Click its `›` to open it.

## Develop

```bash
claude plugin validate tidy
claude plugin test tidy
```

For local development, see the [repository README](../README.md#develop).
