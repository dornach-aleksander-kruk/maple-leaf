<p align="center">
  <img src="logo.svg" alt="Maple Leaf logo" width="160">
</p>

<h1 align="center">Maple Leaf</h1>

<p align="center">
  <em>Let your AI tools play along with your Joplin notes.</em><br>
  A Model Context Protocol (MCP) server for <a href="https://joplinapp.org">Joplin</a>.
</p>

---

> **Status:** 🚧 Early days. Nothing works yet — this repo is a learning project.

## What is this?

Maple Leaf is an [MCP](https://modelcontextprotocol.io) server that lets AI harnesses
(Claude Desktop, Claude Code, Cursor, Zed, and anything else that speaks MCP)
search, read and write notes in Joplin.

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
│ (Claude, …)  │ ◀─────── │           │ ◀───────────── │  localhost:41184 │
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
- **No deleting.** Maple Leaf deliberately has no tool for deleting notes.
  An AI can create and edit, but it can't make your notes disappear.

## Roadmap

- [x] Project skeleton, MCP server over stdio
- [x] Connect to the Joplin Data API (token auth)
- [x] Read tools: list notebooks
- [ ] Read tools: search notes, get note, list tags
- [ ] Write tools: create notebook, create note, update note, move note, tag note
- [x] Tests (against a throwaway Joplin in Docker)
- [ ] Install instructions for popular harnesses

## Requirements (planned)

- Node.js (LTS)
- Joplin with the **Data API** running and its authorization token:
  - desktop app: Tools → Options → Web Clipper → enable the service
  - terminal app: `joplin server start`, token via `joplin config api.token`

## Before you try it

Back up your notes first, e.g. File → Export all → JEX in the desktop app,
or `joplin export --format jex backup.jex` in the terminal app.

## Getting started

_Coming soon._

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
- Tests seed notebooks through the container's Data API, then call Maple Leaf's
  tools through a real MCP client.
- Containers are managed by [Testcontainers](https://testcontainers.com), which
  removes them after the run, even if the tests crash or you press Ctrl+C.
- The first run builds the Joplin image (about half a minute); later runs reuse
  it. To try a different Joplin version, change `JOPLIN_VERSION` in the
  Dockerfile.

## License

[MIT](LICENSE)
