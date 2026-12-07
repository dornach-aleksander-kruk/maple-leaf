# Maple Leaf

MCP server for Joplin, in TypeScript, over stdio. It talks to the Joplin
Data API (`localhost:41184`, token in `JOPLIN_TOKEN`). It's a learning
project, so keep the code clear and comment the *why*.

## Code layout

- `src/interfaces/`: hand-written TypeScript interfaces, **one per file**,
  kebab-case file name (`joplin-config.ts` → `JoplinConfig`), imported with
  `import type`. Don't declare interfaces next to the code that uses them.
- `src/schemas/`: zod schemas, **one per file** (`notebook.ts`). The type
  inferred from a schema (`z.infer`) is exported from the **same file** as
  the schema, not from `interfaces/`.
- `src/tools/`: one MCP tool per file, exported as `registerXxx(server, joplin)`
  and registered in `src/index.ts`.
- `src/joplin-client.ts`: the only place that talks HTTP to Joplin.
- Logic shared by several tools lives in its own module in `src/`
  (e.g. `notebook-tree.ts`), not inside one tool's file.
- Fixed values (timeouts, field lists, labels, lookup sets) go in
  `src/constants.ts`, not next to the code that uses them.

## Tools design

- Design tools around jobs, not one tool per API endpoint (see the
  "Jobs Based Tools" lesson). Tool descriptions say *when and why* the model
  should call the tool.
- Tool names in snake_case (`list_notebooks`).
- Errors go back as `isError: true` with a readable message, not thrown.
- Deleting must always be confirmed by the user through MCP elicitation
  (`src/confirm.ts`), never just by the model, even if the user asked for it
  in chat. Ask again when there's content inside (e.g. notes in a notebook).
  If the client can't elicit, refuse. Delete to Joplin's trash, never
  permanently. The one exception is tags, which Joplin can't trash:
  `delete_tag` may delete a tag for good, but only one no note uses.
- Over stdio, never write to stdout (`console.log`); use `console.error`.

## Tooling

- Package manager: **pnpm** (not npm).
- `pnpm build`, `pnpm typecheck`, `pnpm test` (unit), `pnpm test:e2e`,
  `pnpm test:all`.

## Tests

- Every new tool gets unit tests (`test/unit/`) for its pure logic and e2e
  tests (`test/e2e/`) through a real MCP client.
- E2E tests run against a throwaway Joplin in Docker
  (`test/e2e/joplin/Dockerfile`, managed by Testcontainers). **Tests must
  never use the user's real Joplin profile or a Joplin running on the host.**
- Run the tests and make sure they pass before reporting work as done.
- Keep the README's "Running the tests" section up to date when test setup
  changes.

## Workflow

- Discuss the approach before bigger changes when the user asks to think first.
- Don't commit unless the user asks, and don't push unless asked.
- No `Co-Authored-By` (or any other AI attribution) lines in commit messages.
- Code, comments, README and commit messages are in English.
