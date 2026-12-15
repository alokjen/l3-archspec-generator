# L3 Architecture Spec Generator: PREVIEW (GitHub Copilot or Claude Code)

A test build of the L3 Architecture Spec Generator extension that can use **either GitHub Copilot or Claude Code**
for its model requests. Everything else (the form, progress tracker, Source material builder, baseline analysis and
draft, diagram reading, AppInfo lookup, Download .md) is the same as the released extension, version 0.8.0.

It installs **next to** the released extension: it has its own name, its own commands (all under
**L3 Spec Generator (Preview)**), its own settings (`l3specPreview.*`) and its own saved work. Uninstall it at any
time without affecting the released extension.

## Install

Extensions view → `...` → **Install from VSIX...** → `l3-archspec-generator-preview.vsix`. Requires VS Code 1.106 or later.

## Choose the backend

Run **L3 Spec Generator (Preview): Choose backend**, or set `l3specPreview.backend`:

| Value | Uses |
|---|---|
| `auto` (default) | GitHub Copilot when it offers a Claude model, otherwise Claude Code |
| `copilot` | Always GitHub Copilot (as the released extension does) |
| `claudeCode` | Always Claude Code |

The page header shows which one is in use, for example `Preview · Claude Code · opus · 2 MCP servers`.
**Choose model** lists Copilot's models, or Claude Code's (default, opus, sonnet, haiku, or a model name you type),
depending on the backend.

## How the Claude Code backend works

For each model request the extension runs Claude Code's command line in print mode (`claude -p`), and streams its
reply into the page.

- **Sign-in.** Claude Code uses its own sign-in (your Claude account, or your company's set-up). If it isn't signed
  in, the page says so: open Claude Code in VS Code (or run `claude` in a terminal), sign in, then click Retry.
- **Finding Claude Code.** The extension looks for the `claude` command on PATH, in the usual install folders, and
  inside the Claude Code VS Code extension. If it isn't found, set `l3specPreview.claudeCode.path`.
- **No file or command access.** Claude Code runs with all its built-in tools switched off (`--tools ""`), in an
  empty temporary folder, and without saving sessions. It can't read, change or create files or run commands.
  Your workspace's `CLAUDE.md` is not read; your personal `~/.claude/CLAUDE.md`, if you have one, still is.
- **MCP tools (Knowledge OS, NFR standards).** The MCP servers you have set up for Claude Code are offered: user
  servers, servers added for your workspace folder, and the workspace's `.mcp.json`. The servers in GitHub
  Copilot's `~/.copilot/mcp-config.json` are offered too, so one settings file serves both backends: `"type": "local"`
  is read as `stdio`, a `"tools"` list limits the server to those tools (`"*"` means all), and a server Claude Code
  already has under the same name is used instead. A `cwd` in a Copilot entry is not passed on (use full paths), and
  anything skipped is noted in the output log. `l3specPreview.tools.allow`
  limits them by server name (for example `knowledge` and `nfr`), and `l3specPreview.tools.enabled: false` turns
  them off. **Show available MCP tools** lists the servers that will be offered.
- **MCP time limit.** `l3specPreview.tools.timeoutSeconds` (default 120) is passed to Claude Code as its MCP tool
  time limit; a tool that times out or fails falls back to your input, as the skill requires.
- **AppInfo lookup.** The page's lookup is offered to Claude Code through a small MCP server built into the
  extension, which asks the page for each search. The spreadsheet never leaves your machine, and only the rows a
  search returns are sent to the model, as with Copilot.
- **Images.** Diagram images are sent with the prompt, as with Copilot.
- **One Claude Code process per phase.** A phase's first request starts Claude Code (a few seconds, mostly connecting
  to your MCP servers). Its follow-ups (your answers, revisions, approvals) go to the same process as new messages,
  so they skip the start-up and only your new answer is sent. The process is closed after 10 minutes without a
  request, when another phase starts (at most two are kept), when settings change, when the page closes and when
  VS Code closes. If a kept process fails, the request is retried once with a new one. Other requests (baseline
  analysis and draft, Build source material, sample auto-answers) use a one-off process.
- **Timings.** Every request logs how long it took in **View → Output → L3 Spec Generator (Preview)**, for example
  `Timing (process 3, new): start-up and MCP connections 4.2 s, first text after 9.8 s, model 21.5 s, tools 2.1 s,
  total 27.9 s` or `Timing (process 3, reused): …`.
- **Usage** counts against your Claude Code plan or your company's Claude access, not Copilot's premium requests.

Everything the extension sends and every tool call is logged in **View → Output → L3 Spec Generator (Preview)**.

## Settings

| Setting | Default | Purpose |
|---|---|---|
| `l3specPreview.backend` | `auto` | `auto`, `copilot` or `claudeCode` |
| `l3specPreview.claudeCode.model` | (empty) | Claude Code model alias or ID; empty uses Claude Code's default |
| `l3specPreview.claudeCode.path` | (empty) | Full path to `claude`, if not found automatically |
| `l3specPreview.copilotMcp.enabled` | `true` | With Claude Code, also use the MCP servers in Copilot's `mcp-config.json` |
| `l3specPreview.copilotMcpConfig` | (empty) | Path to Copilot's MCP file, if not `~/.copilot/mcp-config.json` (or `$COPILOT_HOME`) |
| `l3specPreview.model` | (empty) | GitHub Copilot model (id, family or name) |
| `l3specPreview.tools.enabled` | `true` | Offer MCP tools to the model |
| `l3specPreview.tools.allow` | `[]` | Regular expressions: MCP tool names (Copilot) or server names (Claude Code) to offer |
| `l3specPreview.tools.timeoutSeconds` | `120` | MCP tool time limit |
| `l3specPreview.tools.maxRounds` | `8` | Maximum rounds of tool calls in one step |

## What to check while testing

1. Both backends: run **Load sample data** with auto-answer on, through every phase, once with each backend.
2. Claude Code with your MCP servers: Knowledge OS and NFR lookups appear under "Tools used in this phase".
   **Show available MCP tools** shows each server and where it came from (Claude Code or Copilot's file).
3. AppInfo: upload the spreadsheet and check the application IDs (and "AppInfo lookup" under tools used).
4. Diagrams: upload a deck with pictures of diagrams, and analyze it.
5. Build source material from a few of your own documents.
6. Sign-in: sign out of Claude Code and check the message, then sign in and Retry.
