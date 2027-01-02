# Architecture Spec Generator for VS Code

Runs the Architecture Spec Generator page inside VS Code, using Claude through **GitHub Copilot or Claude Code**.
It writes Domain and Product architecture specifications: the page opens with "What are you specifying?" and
follows the type you choose. The page, the form, the phase-by-phase generation, the progress tracker, **Load sample data**, auto-answer
and **Download .md** all work as on the hosted version, and the same with either backend.

- No request goes to claude.ai. Model calls go to GitHub Copilot (through VS Code's Language Model API) or to
  Claude Code (its own sign-in: your Claude account or your company's set-up).
- No public CDN is used. The Markdown, sanitising, Mermaid, PowerPoint (JSZip), PDF (pdf.js) and EMF/WMF drawing
  (rtf.js) libraries are bundled.
- Your work is saved inside VS Code, separately for Domain and Product, and survives closing the tab or restarting
  VS Code. **Change type** in the page's header switches between them without losing anything (the extension
  redraws the page on the other type).
- Work saved by an earlier version (0.10 and before, Product only) carries over into Product the first time it
  opens: the form, source material and baseline. Its phases run again, because the sections changed.
- It runs on its own. The page and both skills (`product-architecture-spec` and `domain-architecture-spec`) are
  bundled inside the VSIX, so it doesn't need the project folder or your claude.ai account. To change a skill,
  rebuild the VSIX (see the end of this file) and reinstall it.
- Filling the form from a Markdown file (**Filled-in intake.md**, with **Download template**) works here too.
- Updating an existing specification works here too: upload a Markdown, PowerPoint (.pptx) or PDF spec under
  **Existing specification** (under **Start with what you have**). Decks and PDFs are converted to text inside VS Code with bundled
  libraries; nothing is sent anywhere except to the model.

## Requirements

- VS Code 1.106 or later (needed to send images of diagrams to the model).
- One of:
  - **GitHub Copilot:** GitHub Copilot Chat installed and signed in, with a Claude model enabled in your Copilot
    plan (your Copilot administrator controls this policy).
  - **Claude Code:** Claude Code installed and signed in (the Claude Code VS Code extension is enough; it includes
    the `claude` command).
- To read diagrams from images, a model that accepts images (Claude models do), allowed by your policy. If images
  can't be sent, those diagrams are marked "Diagram only" and everything else still works.

## Install

1. In VS Code, open the Extensions view.
2. Open the `...` menu and choose **Install from VSIX...**.
3. Select `l3-archspec-generator.vsix`. The Extensions view shows version 0.13.10 once it's installed.

## Use

1. Run **Architecture Spec Generator: Open** from the Command Palette (Ctrl+Shift+P / Cmd+Shift+P).
2. With GitHub Copilot, the first time the page calls a model, VS Code asks you to allow the extension to use
   Copilot's language models. Choose **Allow**.
3. Fill in the form (or click **Load sample data**) and click **Start generation**.
   Source material is optional: upload decks, Word documents, PDFs, Confluence exports and application
   spreadsheets in its section and click **Build source material** to have it built from them (one model call per
   document, no MCP tools), then review it and click **Add to the form**.

The header shows the backend and model in use, for example `Copilot · Claude Opus · 4 MCP tools` or
`Claude Code · opus · 2 MCP servers`.

**Download .md** opens a Save dialog and writes the specification to the folder you choose.

## Shared workspaces

A workspace is a folder your team shares: one folder per Domain or Product, with a `_shared` folder next to the
workspaces that holds the one AppInfo they all use. Setting up `_shared` is a prerequisite: the extension reads it
without asking and never writes to it.

```
<parent folder>
├── _shared/AppInfo.xlsx              ← the one AppInfo for every workspace (read only)
├── <another workspace>/
└── <workspace folder>                ← the folder you open
    ├── <Domain folder>/
    │   ├── input/intake.md           ← fills the form; has the line "Type: Domain"
    │   └── output/<name>-domain-spec-v1.0.md
    └── <Product folder>/
        ├── input/intake.md           ← "Type: Product", and its Domain under "## Domain"
        ├── input/<documents>         ← go into Source material
        └── output/<name>-spec-v2.0.md, source-material.md, <name>-changes-v2.0.md
```

On the "What are you specifying?" screen click **Open a shared workspace…**:

| Way | What it needs |
|---|---|
| **Open a folder** (recommended) | A folder on this computer: your SharePoint folder synced by OneDrive (**Sync** in SharePoint; check with IT that syncing the library is allowed), a network drive or a Git clone. The extension reads and writes only that folder and the `_shared` folder next to it (read only); OneDrive uploads the changes. No sign-in is needed. |
| **SharePoint folder URL** | Only when `l3spec.sharepoint.enabled` is on (see below). |
| **Use sample workspace** | Nothing. A fictional workspace kept in VS Code, for trying the flow. |
| **Open a zip downloaded from SharePoint** | Select the workspace and the `_shared` folder in SharePoint and Download. Saving then gives you the files to upload back to `output/`. |

Loading a folder fills the right form (Domain or Product) from `intake.md`, uses the latest spec in `output/` as the
existing specification, puts the documents in `input/` into Source material, and gives a Product its Domain
folder's latest spec as context. A one-line bar at the top of the form shows the folder, where it saves,
**Switch folder** and **Close workspace**. When Validation is approved the spec is saved to `output/` as a new
version, never overwriting one; if a colleague saved a newer one you're warned and offered the next number.

With a OneDrive-synced folder: a colleague's save shows up once OneDrive has synced it (click **Refresh**); if two
people save at once OneDrive keeps both copies, and the extension ignores the conflict copies; online-only files
are downloaded when read. The extension reopens the folder when VS Code restarts; **Close workspace** forgets it.

### Opening SharePoint directly (off until IT registers an app)

The extension can also open a SharePoint folder URL through **Microsoft Graph** with VS Code's Microsoft sign-in
(delegated permission `Files.ReadWrite.All`: the files you can already open, nothing more). Most organizations
don't allow VS Code's own sign-in app to read SharePoint files, so this is off by default. To turn it on, ask IT
for an app registration in Microsoft Entra ID that is a **public client (mobile and desktop)** with the delegated
Microsoft Graph permission `Files.ReadWrite.All` (or `Sites.Selected` limited to the workspace site), then set
`l3spec.sharepoint.enabled` to `true` and the app's client ID and tenant below. Every request is logged in
**View → Output → Architecture Spec Generator**; a refused sign-in (for example `AADSTS65001`) says why.

## Choose the backend and model

Run **Architecture Spec Generator: Choose backend**, or set `l3spec.backend`:

| Value | Uses |
|---|---|
| `auto` (default) | GitHub Copilot when it offers a Claude model, otherwise Claude Code |
| `copilot` | Always GitHub Copilot |
| `claudeCode` | Always Claude Code |

With `auto`, people who already used the extension with GitHub Copilot see no change.

**Architecture Spec Generator: Choose model** lists Copilot's models (Claude models first; or set `l3spec.model`), or Claude
Code's (its default, opus, sonnet, haiku, or a model name you type; or set `l3spec.claudeCode.model`), depending on
the backend.

**Request size.** The hosted page's 256 KiB limit doesn't apply here: each request may be as large as the chosen
model takes. Copilot reports each model's input limit; Claude Code's models take 200,000 tokens. The page counts 3
bytes per token and keeps 16,000 tokens for the reply (about 530 KiB with Claude Code), and shows the figure under
**Attach files**. The Output panel logs it ("Request limit: …"). After changing the backend or model, reopen the page
so it uses the new limit.

## How the Claude Code backend works

For each model request the extension runs Claude Code's command line in print mode (`claude -p`), and streams its
reply into the page.

- **Sign-in.** Claude Code uses its own sign-in. If it isn't signed in, the page says so: open Claude Code in
  VS Code (or run `claude` in a terminal), sign in, then click Retry.
- **Finding Claude Code.** The extension looks for the `claude` command on PATH, in the usual install folders, and
  inside the Claude Code VS Code extension. If it isn't found, set `l3spec.claudeCode.path`.
- **No file or command access.** Claude Code runs with all its built-in tools switched off (`--tools ""`), in an
  empty temporary folder, and without saving sessions. It can't read, change or create files or run commands.
  Your workspace's `CLAUDE.md` is not read; your personal `~/.claude/CLAUDE.md`, if you have one, still is.
- **Images.** Diagram images are sent with the prompt, as with Copilot.
- **One Claude Code process per phase.** A phase's first request starts Claude Code (a few seconds, mostly connecting
  to your MCP servers). Its follow-ups (your answers, revisions, approvals) go to the same process as new messages,
  so they skip the start-up and only your new answer is sent. The process is closed after 10 minutes without a
  request, when another phase starts (at most two are kept), when settings change, when the page closes and when
  VS Code closes. If a kept process fails, the request is retried once with a new one. Other requests (baseline
  analysis and draft, Build source material, sample auto-answers) use a one-off process.
- **Timings.** Every request logs how long it took in **View → Output → Architecture Spec Generator**, for example
  `Timing (process 3, new): start-up and MCP connections 4.2 s, first text after 9.8 s, model 21.5 s, tools 2.1 s,
  total 27.9 s` or `Timing (process 3, reused): …`.
- **Usage** counts against your Claude Code plan or your company's Claude access, not Copilot's premium requests.

## MCP tools (Knowledge OS, enterprise NFR standards and others)

The model automatically finds your MCP tools and runs them when a skill needs them. Knowledge OS is the first
source for current-state application data, data classification and application IDs, and the enterprise NFR
standards are the first source for NFRs; your input fills anything they don't cover. The skill cites the tool as
the source in the specification.

Where the tools come from:

- **GitHub Copilot:** the MCP tools registered in VS Code. If a tool you expect is missing, start its server first:
  run **MCP: List Servers** and start it.
- **Claude Code:** the MCP servers set up for Claude Code (user servers, servers added for your workspace folder,
  and the workspace's `.mcp.json`), plus the servers in GitHub Copilot's `~/.copilot/mcp-config.json`, so one
  settings file serves both backends. In the Copilot file, `"type": "local"` is read as `stdio`, a `"tools"` list
  limits the server to those tools (`"*"` means all), and a server Claude Code already has under the same name is
  used instead. A `cwd` in a Copilot entry is not passed on (use full paths), and anything skipped is noted in the
  output log. Set `l3spec.copilotMcp.enabled` to `false` to use only Claude Code's own servers.

AppInfo isn't an MCP tool: upload the AppInfo spreadsheet on the form, and the page gives the model an
`appinfo_lookup` tool that searches it (see the main README). With Claude Code it is offered through a small MCP
server built into the extension, which asks the page for each search. The spreadsheet never leaves your machine,
and only the rows a search returns are sent to the model. The lookup is offered whenever a spreadsheet is loaded,
even with `l3spec.tools.enabled` set to `false`.

- Only MCP tools (plus the page's own AppInfo lookup) are offered to the model. VS Code's built-in tools and
  Claude Code's built-in tools (which can edit files or run commands) are not, and a request for any tool that
  wasn't offered is refused.
- While a phase is generating, the page shows each tool being queried. Afterwards, the phase lists the
  tools it used.
- Every tool call and its result is logged in **View → Output → Architecture Spec Generator**.
- **Architecture Spec Generator: Show available MCP tools** lists the tools (Copilot) or servers, with where each came from
  (Claude Code). The page header shows how many there are.
- Depending on your approval settings, VS Code may ask you to approve a tool call before it runs.
- If a tool returns an error or doesn't respond within 2 minutes, the call is cancelled and the model falls back
  to your input for that data. The specification notes that the tool was unavailable. If your input doesn't
  cover the data, the phase pauses and asks you for it. A tool that failed isn't called again in the same step,
  and the phase lists it as "(failed)" or "(timed out)".
- When you test with the fictional sample, auto-answers never call tools. The phases themselves still query
  Knowledge OS and the NFR standards first, and real data would take precedence over the fictional sample, so
  set `l3spec.tools.enabled` to `false` for a clean sample run and turn it back on for real specifications.

The tools run with the access your MCP servers already have. If a server has tools that change data,
use `l3spec.tools.allow` to offer only the read-only lookups a skill needs.

## Settings

| Setting | Default | Purpose |
|---|---|---|
| `l3spec.backend` | `auto` | `auto`, `copilot` or `claudeCode` |
| `l3spec.model` | (empty) | GitHub Copilot model (id, family or name); empty uses the first available Claude model |
| `l3spec.claudeCode.model` | (empty) | Claude Code model alias or ID; empty uses Claude Code's default |
| `l3spec.claudeCode.path` | (empty) | Full path to `claude`, if not found automatically |
| `l3spec.copilotMcp.enabled` | `true` | With Claude Code, also use the MCP servers in Copilot's `mcp-config.json` |
| `l3spec.copilotMcpConfig` | (empty) | Path to Copilot's MCP file, if not `~/.copilot/mcp-config.json` (or `$COPILOT_HOME`) |
| `l3spec.tools.enabled` | `true` | Set to `false` to stop the model from using MCP tools |
| `l3spec.tools.allow` | `[]` | Regular expressions: only matching MCP tools (Copilot) or servers (Claude Code) are offered, for example `knowledge` and `nfr`. Empty offers all |
| `l3spec.tools.timeoutSeconds` | `120` | Seconds to wait for an MCP tool before falling back to your input |
| `l3spec.tools.maxRounds` | `8` | Maximum rounds of tool calls in one generation step before the model must finish its reply |
| `l3spec.sharepoint.enabled` | `false` | Offer a SharePoint folder URL for shared workspaces (needs the app below) |
| `l3spec.sharepoint.clientId` | (empty) | Client ID of the app IT registered for this extension |
| `l3spec.sharepoint.tenant` | (empty) | Tenant ID or domain for that app |
| `l3spec.sharepoint.scopes` | `["Files.ReadWrite.All"]` | Microsoft Graph permissions to ask for; IT may prefer `Sites.Selected` |

## Rebuild after changing the page or the skill

Needs Node.js and access to an npm registry. If you changed a skill part under `skill/`, rebuild the skills first
(from the project folder), then package from the `vscode-extension` folder:

```
node scripts/build-skill.js        # from the project folder, after changing a skill part
cd vscode-extension
npm install
npm run package
```

This copies the page from the parent folder into `media/web/`, copies the libraries into `media/vendor/`,
and produces `l3-archspec-generator.vsix`.
