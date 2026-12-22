# annotated-report

A Claude Code plugin for HTML reports you can talk to. Claude writes a report,
you open it in your browser, select text or drag a box over a chart, and type a
question. Claude gets the note in your session and answers on that spot: a
small pin appears next to what you marked. Ask for a change, and Claude edits
the report and the page reloads.

## Install

In Claude Code:

```
/plugin marketplace add siddhartpai/annotated-report
/plugin install annotated-report@annotated-report
```

From a shell:

```sh
claude plugin marketplace add siddhartpai/annotated-report
claude plugin install annotated-report@annotated-report
```

Requires Python 3.9 or later and a local Claude Code session (terminal,
desktop app or IDE). A cloud session cannot reach your `localhost`.

## Use

Ask Claude for a report, for example:

> Make an annotated report of last month's signups from signups.csv

Claude writes `reports/<topic>/report.html`, starts a small local server and
opens the page. Then:

1. Select text, or drag over a chart or image. To mark any other section (a
   card, a table row), hold ⌘/Ctrl + Shift and drag. The box snaps to the
   section it matches; hold ⌥/Alt while you drag for a free area.
2. Type your note in the box at the bottom and press Enter.
3. Claude's answer appears as a pin next to what you marked. Click the pin to
   read it. Esc or a click outside closes it.
4. Click a waiting label to edit, cancel or stop a request.

You can also run the skill directly with `/annotated-report:annotated-report`.

## How it works

`skills/annotated-report/scripts/bridge.py` serves the report and injects
`overlay.js`. Notes go to `<report folder>/.annotated-report/`. A background
`wait` command in your session ends when a note arrives, so Claude wakes up
with it, and `reply` pushes the answer back to the page live. The optional
`PreToolUse` hook (`stop_hook.py`) lets a Stop on the page end Claude's turn.

## Tests

```sh
cd skills/annotated-report
python3 -m pip install pytest playwright
python3 -m pytest tests
```

The browser tests use your installed Google Chrome.

## License

MIT. See `LICENSE` and `THIRD_PARTY_NOTICES.md`.
