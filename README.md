<p align="center">
  <img src="logo.svg" alt="Maple Leaf logo" width="160">
</p>

<h1 align="center">Maple Leaf</h1>

<p align="center">
  <em>Let your AI tools play along with your Joplin notes.</em><br>
  A Model Context Protocol (MCP) server for <a href="https://joplinapp.org">Joplin</a>.
</p>

<p align="center">
  <a href="https://www.npmjs.com/package/maple-leaf"><img src="https://img.shields.io/npm/v/maple-leaf" alt="npm version"></a>
  <a href="https://github.com/dornach-aleksander-kruk/maple-leaf/actions/workflows/ci.yml"><img src="https://github.com/dornach-aleksander-kruk/maple-leaf/actions/workflows/ci.yml/badge.svg?branch=main" alt="CI status"></a>
  <a href="LICENSE"><img src="https://img.shields.io/npm/l/maple-leaf" alt="License: MIT"></a>
</p>

---

> **Status:** Nineteen tools for notebooks, notes, to-dos, tags and the trash, tested against a real Joplin in Docker. Supported harnesses: Claude Code, OpenCode and VS Code (GitHub Copilot). Built as a learning project.

## What is this?

Maple Leaf is an [MCP](https://modelcontextprotocol.io) server that lets AI harnesses
search, read and write notes in Joplin.

It supports three harnesses, each with its own install guide below:

- [Claude Code](#claude-code)
- [OpenCode](#opencode)
- [VS Code with GitHub Copilot](#vs-code-github-copilot)

Other MCP clients may work too, but they aren't tested. To delete anything,
the client must support MCP elicitation (see [Design decisions](#design-decisions)).

### Where does the name come from?

Joplin, the note-taking app, is named after Scott Joplin, the ragtime composer
and pianist. His best-known piece is the *Maple Leaf Rag* (1899) — so this
project borrows its title. No relation to Canada, and no RAG inside: Maple Leaf
is a plain MCP server, not a retrieval-augmented generation app.

## Why another Joplin MCP?

Several Joplin MCP servers already exist, and they're good. This one is built
from scratch on purpose: reinventing the wheel is a great way to learn how
the wheel works. Expect clear code, small steps and plenty of comments.

## How it works

```
┌──────────────┐   MCP    ┌───────────┐  HTTP + token  ┌──────────────────┐
│  AI harness  │ ───────▶ │Maple Leaf │ ─────────────▶ │  Joplin Data API │
│              │ ◀─────── │           │ ◀───────────── │  localhost:41184 │
└──────────────┘          └───────────┘                └──────────────────┘
```

Maple Leaf talks to Joplin through its
[Data API](https://joplinapp.org/help/api/references/rest_api/), which runs
alongside the Web Clipper service in the Joplin desktop app.

## Design decisions

- **Language:** TypeScript, using the official
  [MCP TypeScript SDK](https://github.com/modelcontextprotocol/typescript-sdk)
- **Transport:** stdio — the harness starts Maple Leaf as a child process
- **MCP primitives:** tools only (for now)
- **Deleting always asks you first.** The AI can't delete anything on its own,
  even when you tell it to. Maple Leaf itself shows you a confirmation prompt
  (MCP [elicitation](https://modelcontextprotocol.io/specification/2025-06-18/client/elicitation)),
  which the AI can't answer for you, and asks a second time if a notebook has
  notes inside. If your app can't show such prompts, Maple Leaf refuses to
  delete. Deleted notebooks and notes go to Joplin's trash, so they can be
  restored. Tags are the one exception: Joplin has no trash for them, so
  `delete_tag` only deletes tags no note uses, where all you lose is the name.

## Tools

| Tool | What it does |
| --- | --- |
| `list_notebooks` | Lists all notebooks as a tree, with ids and full paths (e.g. `Backend / Node.js`), so the AI can pick the one that fits a note best. Read-only. |
| `create_notebook` | Creates a notebook, at the top level or inside another one, when nothing existing fits. Refuses to create a duplicate in the same place (`backend` next to `Backend`) and points to the existing notebook instead. |
| `delete_notebook` | Moves a notebook, with its sub-notebooks and notes, to Joplin's trash. Always asks you to confirm, and asks again if it has notes ("Notebook Kafka has 3 notes. Are you sure…?"). |
| `search_notes` | Finds notes by words in their title or body ([Joplin search syntax](https://joplinapp.org/help/apps/search/): `"phrases"`, `kafk*`, `-word`), everywhere or inside one notebook. Notes with the word in their title come first, and each result has its notebook path and a short excerpt around the match. Without a query, lists a notebook's notes (titles only). Read-only. |
| `get_note` | Reads one note in full: title, notebook path and the whole Markdown body, for when a search excerpt isn't enough ("what's on my to-do list?"). Read-only. |
| `list_todos` | Lists your to-dos, soonest due first, with notebook paths, due times and an overdue flag: "what do I have to do this week?". Open ones by default; can show done ones too, limit to one notebook (with sub-notebooks) or to what's due before a given time. Read-only. |
| `list_trash` | Shows what's in Joplin's trash, newest first: deleted notebooks (with how many notes went with them), notes and to-dos, each with where it was and when it was deleted. Handy for "where did my note go?". Read-only. |
| `restore_from_trash` | Brings a deleted notebook, note or to-do back to where it was: "undo that delete". A notebook comes back with everything of it that's in the trash, including notes you deleted from it earlier. A note inside a deleted notebook is only restored together with the notebook. |
| `list_tags` | Lists all tags A–Z with how many notes each has (trash not counted), so the AI reuses an existing tag instead of making a near duplicate, or checks a tag's exact name before searching with `tag:`. Read-only. |
| `create_note` | Saves a new note with a Markdown body in a notebook. Refuses a second note with the same title in the same notebook (e.g. when the AI retries) and points to the existing one. |
| `create_todo` | Adds a task as a Joplin to-do (a note with a checkbox), optionally with a due date and time that Joplin reminds you of ("remind me to renew the cert on Thursday at 9"). Refuses a duplicate of an open to-do or note with the same title in that notebook, but lets you add a recurring task again once the last one is ticked off. |
| `update_todo` | Ticks a to-do off (or reopens it), moves or removes its due date, or renames it: "I renewed the cert", "push the report to Monday". The answer gives the old values, so a mistake is easy to undo. |
| `delete_todo` | Moves a to-do to Joplin's trash. Always asks you to confirm first, saying whether it's still open and when it's due ("Delete open to-do Renew cert from Work / Ops, due …?"). Refuses plain notes. |
| `update_note` | Changes a note (or a to-do's body): renames it, appends text at the end, or replaces one exact passage. Replacing the whole body always asks you to confirm first, since the old text is lost. Can refuse to save if you edited the note in Joplin after the AI read it. |
| `move_note` | Moves a note to another notebook; its content stays as it is. Checks the notebook exists first (Joplin itself would hide the note in a notebook that doesn't). |
| `tag_note` | Puts one or more tags on a note or to-do. Reuses an existing tag whatever its case (`Kafka` finds `kafka`) and creates the ones that don't exist yet, saying which are new so near duplicates stand out. Tagging twice changes nothing. |
| `untag_note` | Takes one or more tags off a note or to-do ("it's not a draft any more"). The note's content and the tag itself stay; other notes keep their tags. |
| `delete_tag` | Deletes a tag no note uses any more, e.g. a typo or an old tag `list_tags` shows with 0 notes. Joplin has no trash for tags, so this one is permanent: it always asks you to confirm and refuses tags still on notes (take them off with `untag_note` first). |
| `delete_note` | Moves a note to Joplin's trash. Always asks you to confirm first ("Delete note Topics from Backend / Kafka?"). |

## Requirements

- Node.js 22+ (it comes with `npx`, which downloads and runs Maple Leaf)
- Joplin with the **Data API** running and its authorization token:
  - desktop app: Tools → Options → Web Clipper → enable the service
  - terminal app: `joplin server start`, token via `joplin config api.token`

## Before you try it

Back up your notes first, e.g. File → Export all → JEX in the desktop app,
or `joplin export --format jex backup.jex` in the terminal app.

## Getting started

Maple Leaf is published to npm as
[`maple-leaf`](https://www.npmjs.com/package/maple-leaf). There's nothing to
install by hand: your harness starts it with `npx -y maple-leaf`, and npm
downloads it the first time.

### 1. Start the Joplin Data API

- **Desktop app:** Tools → Options → Web Clipper → enable the service. The
  token is shown on the same screen.
- **Terminal app:** run `joplin server start` in a separate terminal and leave
  it running.

### 2. Connect your harness

Follow the guide for yours: [Claude Code](#claude-code),
[OpenCode](#opencode) or [VS Code](#vs-code-github-copilot). Each one needs
the Joplin token.

### Run from source instead

To try changes of your own, or a version that isn't on npm yet, build it
yourself (you'll need [pnpm](https://pnpm.io)):

```bash
git clone https://github.com/dornach-aleksander-kruk/maple-leaf.git
cd maple-leaf
pnpm install
pnpm build
```

Then, in your harness's config, replace `npx -y maple-leaf` with the full path
to `node` followed by the full path to `dist/index.js`. From the `maple-leaf`
directory, `"$(which node)" "$(pwd)/dist/index.js"` gives you both. For
Claude Code, for example:

```bash
claude mcp add maple-leaf --scope user \
  -e JOPLIN_TOKEN=<your token> \
  -- "$(which node)" "$(pwd)/dist/index.js"
```

**After changing the code, run `pnpm build`.** Harnesses run
`dist/index.js`, not the TypeScript sources. Then restart the server in your
harness so it picks up the new build.

### Good to know (all harnesses)

- When the AI wants to delete something, Maple Leaf asks **you** in a prompt
  the harness shows. Tick the box and accept to confirm; anything else
  (decline, cancel, no answer within 10 minutes) keeps it.
- With the terminal app, avoid editing notes in interactive `joplin` while
  `joplin server start` is running. Both use the same SQLite database. One-off
  read commands are fine.
- If Joplin isn't running, the token is wrong or missing, or another program
  uses the port, the tools say so (and what to check) instead of failing
  silently. The server also checks Joplin once at start and writes the result
  to the harness's MCP log.
- Each request to Joplin gives up after 10 seconds, so a hung Joplin can't
  freeze the chat. On a very slow machine or a huge profile, raise it with
  `JOPLIN_TIMEOUT_MS` in the server's env (e.g. `30000`), the same way you
  set `JOPLIN_PORT`.

## Claude Code

### Add the server

```bash
# Terminal app: reads the token straight from Joplin's config
claude mcp add maple-leaf --scope user \
  -e JOPLIN_TOKEN="$(joplin config api.token | sed 's/^api\.token = //')" \
  -- npx -y maple-leaf

# Desktop app: paste the token from the Web Clipper settings
claude mcp add maple-leaf --scope user \
  -e JOPLIN_TOKEN=<your token> \
  -- npx -y maple-leaf
```

- `--scope user` makes Maple Leaf available in all your projects. Use
  `--scope local` to add it to the current project only.
- The token is saved in `~/.claude.json`, outside any repo. Don't use
  `--scope project`: it writes `.mcp.json` into the repo, token included.
- If Joplin's Data API uses a port other than 41184, add `-e JOPLIN_PORT=<port>`.
- Keep the `--` before the command: everything after it is the command that
  starts Maple Leaf, everything before it goes to `claude mcp add`.

Check it with `claude mcp get maple-leaf`; it should say `Status: ✔ Connected`.
(It prints the token too, so don't paste its output anywhere public.) Then
start a new `claude` session and ask something like *"Which of my Joplin
notebooks fits a note about Postgres indexes?"*. Claude asks for permission
the first time it calls a tool.

To remove it: `claude mcp remove maple-leaf --scope user`. If you regenerate
the Joplin token, remove it and add it again.

### Allow the delete tools (required for deleting)

**Without these rules, deleting may not work.** Claude Code checks every
tool call with its own permissions before Maple Leaf sees it. In auto mode it
blocks `delete_notebook`, `delete_note`, `delete_todo` and `delete_tag`
outright as destructive actions, so Maple Leaf never gets to ask you
anything.

Add an allow rule to `~/.claude/settings.json`, merging it with what's
already there:

```json
{
  "permissions": {
    "allow": [
      "mcp__maple-leaf__delete_notebook",
      "mcp__maple-leaf__delete_note",
      "mcp__maple-leaf__delete_todo",
      "mcp__maple-leaf__delete_tag"
    ]
  }
}
```

This is safe: the rules only let the call reach Maple Leaf, and Maple Leaf
still asks **you** to confirm every delete in a prompt the AI can't answer
(see [Design decisions](#design-decisions)). Without the rules you'd get two
layers of confirmation in normal mode, and none that works in auto mode.

Only allow this for the delete tools, not for direct access to the Joplin API
(e.g. `curl` with your token): such calls skip Maple Leaf and its
confirmation entirely.

### Good to know

- To pick up a new version (or a new build, if you
  [run from source](#run-from-source-instead)), start a new session or
  reconnect the server from `/mcp`.
- When the AI wants to delete something, Claude Code shows Maple Leaf's
  question in a dialog (Esc counts as no). If no dialog shows up and the delete is "blocked" or
  "denied", the allow rule from
  [the step above](#allow-the-delete-tools-required-for-deleting) is missing.
- Claude Code loads MCP servers when a session starts, so a session that was
  already open won't see a newly added server.

## OpenCode

This guide is for OpenCode's current config format (V2, `mcp.servers`).

### Add the server

```bash
# Terminal app: reads the token straight from Joplin's config
opencode mcp add maple-leaf --global \
  --env JOPLIN_TOKEN="$(joplin config api.token | sed 's/^api\.token = //')" \
  -- npx -y maple-leaf

# Desktop app: paste the token from the Web Clipper settings
opencode mcp add maple-leaf --global \
  --env JOPLIN_TOKEN=<your token> \
  -- npx -y maple-leaf
```

- `--global` writes to `~/.config/opencode/opencode.json`, outside any repo,
  so Maple Leaf is available in all your projects. **Don't leave it out:**
  without it, the server and your token go into `opencode.json` in the
  current project, where they're easy to commit by mistake.
- If Joplin's Data API uses a port other than 41184, add
  `--env JOPLIN_PORT=<port>`.

The command adds this to the config, which you can also write by hand:

```jsonc
{
  "$schema": "https://opencode.ai/config.json",
  "mcp": {
    "servers": {
      "maple-leaf": {
        "type": "local",
        "command": ["npx", "-y", "maple-leaf"],
        "environment": {
          "JOPLIN_TOKEN": "<your token>"
        }
      }
    }
  }
}
```

To keep the token out of the file, set `JOPLIN_TOKEN` in your shell profile
and write `"JOPLIN_TOKEN": "{env:JOPLIN_TOKEN}"` instead. (OpenCode doesn't
expand `$JOPLIN_TOKEN` in JSON, only `{env:...}`, and an unset variable
becomes an empty string, which Maple Leaf reports as a missing token.)

Check it with `opencode mcp list` (it should show `maple-leaf  connected`) or
with `/mcps` inside OpenCode. Then ask something like *"Which of my Joplin
notebooks fits a note about Postgres indexes?"*.

To remove it, delete the `maple-leaf` entry from the config file.
Disconnecting it in `/mcps` doesn't change the config.

### Permissions

OpenCode names the tools `maple-leaf_<tool>` (e.g. `maple-leaf_list_tags`).
With no permission rules it **asks before every tool call**, which also works
for deleting: OpenCode asks first, then Maple Leaf asks again in its own form.

To skip OpenCode's question for the read-only tools, add rules to the same
config file. The last matching rule wins:

```jsonc
{
  "permissions": [
    { "action": "maple-leaf_list_*", "resource": "*", "effect": "allow" },
    { "action": "maple-leaf_search_notes", "resource": "*", "effect": "allow" },
    { "action": "maple-leaf_get_note", "resource": "*", "effect": "allow" }
  ]
}
```

You can also allow `maple-leaf_delete_*`: Maple Leaf still asks **you** to
confirm every delete in a form the AI can't answer. Don't allow direct
access to the Joplin API (e.g. `curl` with your token): such calls skip
Maple Leaf and its confirmation entirely.

### Good to know

- Maple Leaf's delete confirmation shows up as a form (*"maple-leaf is
  requesting input"*). Dismissing the form cancels it, and nothing is
  deleted.
- To pick up a new version (or a new build, if you
  [run from source](#run-from-source-instead)), disconnect and connect the
  server again in `/mcps`, or restart OpenCode.

## VS Code (GitHub Copilot)

This guide is for chat sessions running on the Copilot harness. VS Code's
older `mcp.json` files (`servers` format, the "Local" harness) are
deprecated and due to be removed in February 2027, so they aren't covered
here.

### Add the server

Copilot reads its MCP servers from `~/.copilot/mcp-config.json` (or
`$COPILOT_HOME/mcp-config.json` if you set `COPILOT_HOME`). Create the file,
or merge this into it:

```json
{
  "mcpServers": {
    "maple-leaf": {
      "type": "stdio",
      "command": "npx",
      "args": ["-y", "maple-leaf"],
      "env": {
        "JOPLIN_TOKEN": "<your token>"
      },
      "tools": ["*"]
    }
  }
}
```

- VS Code started from the desktop may not have your shell's `PATH` (nvm,
  Volta, …), and then it can't find `npx`. If the server doesn't start, run
  `code` from a terminal, or [run from source](#run-from-source-instead) with
  the full paths to `node` and `dist/index.js` in `command` and `args`.
- The token stays in your home directory, outside any repo. **Don't put this
  in a workspace `.mcp.json` or `.vscode/mcp.json`**: those live in the repo,
  token included.
- To keep the token out of the file, write `"JOPLIN_TOKEN": "${JOPLIN_TOKEN}"`
  and set the variable where VS Code can see it (e.g. your shell profile, then
  start `code` from that shell). Use the braces: a bare `$JOPLIN_TOKEN` is
  taken literally.
- If Joplin's Data API uses a port other than 41184, add
  `"JOPLIN_PORT": "<port>"` to `env`.

You can also run **MCP: Add Server** from the Command Palette and choose
**Copilot Global**; it writes to the same file.

Then open Copilot Chat and ask something like *"Which of my Joplin notebooks
fits a note about Postgres indexes?"*. Maple Leaf's tools show up in the
chat's tools picker.

To remove it, delete the `maple-leaf` entry from the file.

### Permissions

With the default **Manual permissions**, VS Code asks before each tool call
(**Allow Once**, or **In this Session** / **Always Allow** from the
dropdown). Choosing **Always Allow** for the read-only tools (`list_*`,
`search_notes`, `get_note`) saves you the clicks.

For deleting, VS Code asks first, then Maple Leaf asks again in its own
form. Even with **Allow all**, which skips VS Code's confirmations, Maple
Leaf's own question still comes, and the AI can't answer it for you.

### Good to know

- Maple Leaf's delete confirmation needs an active chat turn. In
  **Autopilot**, VS Code cancels such requests, so Maple Leaf deletes
  nothing there: run deletes in a normal chat turn.
- To see Maple Leaf's logs, run **MCP: List Servers**, pick `maple-leaf` and
  choose **Show Output**. To pick up a new version (or a new build, if you
  [run from source](#run-from-source-instead)), stop the server and start it
  again from the same menu.

## Development

You need Node.js 22+ and [pnpm](https://pnpm.io). The end-to-end tests also
need [Docker](https://docs.docker.com/get-docker/).

```bash
pnpm install
pnpm build        # compile src/ to dist/
pnpm typecheck    # type-check src/ and test/
```

### Running the tests

```bash
pnpm test         # unit tests: fast, no Joplin or Docker needed
pnpm test:watch   # unit tests, re-run on every change
pnpm test:e2e     # end-to-end tests against a real Joplin in Docker
pnpm test:all     # both
```

**Unit tests** (`test/unit/`) check the pure logic, like turning Joplin's flat
folder list into a notebook tree.

**End-to-end tests** (`test/e2e/`) check the whole chain the way a harness uses
it:

```
Vitest ──▶ MCP client ──stdio──▶ dist/index.js ──HTTP──▶ Joplin (Docker)
```

- Each test file starts a fresh Joplin CLI in a container
  ([`test/e2e/joplin/Dockerfile`](test/e2e/joplin/Dockerfile)) with an empty
  profile and a fixed token (`test-token`). **Nothing from your machine is
  mounted, so the tests can't touch your real notes** — they don't even need
  your Joplin to be running.
- Tests seed notebooks and notes through the container's Data API, then call
  Maple Leaf's tools through a real MCP client.
- Joplin's search index catches up with new notes 10–20 seconds after they're
  saved, so the `search_notes` tests seed everything first and wait for the
  index before they start.
- Containers are managed by [Testcontainers](https://testcontainers.com), which
  removes them after the run, even if the tests crash or you press Ctrl+C.
- The first run builds the Joplin image (about half a minute); later runs reuse
  it. To try a different Joplin version, change `JOPLIN_VERSION` in the
  Dockerfile.

**CI** ([`.github/workflows/ci.yml`](.github/workflows/ci.yml)) runs the
typecheck, the unit tests and the e2e tests on GitHub Actions for every push to
`main` and every pull request. Changes that only touch docs (`*.md`, `LICENSE`,
the logo) skip it.

### Releasing

1. Move the `[Unreleased]` entries in [`CHANGELOG.md`](CHANGELOG.md) under the
   new version and bump `version` in `package.json` (the server reports it to
   clients from there).
2. Commit, then tag the commit: `git tag -a v1.2.3 -m "v1.2.3"`.
3. `pnpm publish`. Its `prepublishOnly` script cleans `dist/`, then runs the
   typecheck and all the tests (Docker needed), and the publish stops if any
   of them fail. pnpm also refuses to publish from a branch other than `main`
   or with uncommitted changes.
4. Push the commit and the tag: `git push && git push --tags`.

The package contains only `dist/` (without source maps), `README.md`,
`LICENSE` and `package.json`; check with `npm pack --dry-run`.

## License

[MIT](LICENSE)
