# VS Code extension tests

Host-side tests for the VS Code extension's two backends (GitHub Copilot and Claude Code). They load
`extension.js` with a mocked `vscode` module and a fake `claude` command, so no model is called, nothing is
signed in to, and your own `~/.claude.json` and `~/.copilot/mcp-config.json` are never read.

```
node tests/vscode-extension/run-all.js                         # the released extension (vscode-extension/)
L3_TARGET=preview node tests/vscode-extension/run-all.js       # the preview (vscode-extension-preview/, built earlier)
```

Run `npm run build` in the extension folder first to test with the real page; without it a stub page is used.
Needs Node.js 18 or later on macOS or Linux (on Windows, use WSL or Git Bash: the fake `claude` is started through
its `#!` line).

| File | What it checks |
|---|---|
| `test-backends.js` | Commands; `auto` picks Copilot when it has a Claude model, else Claude Code; the AppInfo lookup through the built-in MCP server; MCP servers from Claude Code's settings and `tools.allow`; `--tools ""`, empty working folder, MCP time limit; images; sign-in error; cancel before and during a request; Claude Code not found |
| `test-process-reuse.js` | One Claude Code process per phase: follow-ups reuse it and send only the new answer; timing lines; a changed conversation starts a new process; at most two kept; one-off requests end; a failed kept process is retried; cancel; processes closed when VS Code closes |
| `test-copilot-mcp.js` | Servers read from Copilot's `mcp-config.json`: `local` → `stdio`, `http` with headers, `tools` lists, `cwd` not passed, Claude Code's server wins on a name clash, skipped entries logged, `tools.allow`, `copilotMcp.enabled`, `copilotMcpConfig`, an invalid file, no file |

`webview-types-e2e.py` (Python and Playwright, run on its own) loads the page inside VS Code's webview exactly as
the extension builds it, with a simulated host: the Domain / Product chooser, per-type saved work, saving pending
work before switching type, and carrying over work saved by the earlier single-type page. Run `node build.js` in
`vscode-extension/` first.

```
python3 tests/vscode-extension/webview-types-e2e.py
```

The released extension only: the preview can no longer be built from the current page.

Supporting files: `common.js` (chooses the extension, builds a throw-away sandbox in the temp folder with the
fixtures, puts the fake `claude` first on PATH, counts results) and `fake-claude.js` (speaks Claude Code's
stream-json protocol, keeps running between messages like the real one, records its arguments and messages, and
can simulate a slow reply, a sign-in error or a failure).
