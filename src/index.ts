#!/usr/bin/env node
import { createRequire } from "node:module";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { configFromEnv, JoplinClient } from "./joplin-client.js";
import { registerCreateNote } from "./tools/create-note.js";
import { registerCreateNotebook } from "./tools/create-notebook.js";
import { registerCreateTodo } from "./tools/create-todo.js";
import { registerDeleteNote } from "./tools/delete-note.js";
import { registerDeleteNotebook } from "./tools/delete-notebook.js";
import { registerDeleteTag } from "./tools/delete-tag.js";
import { registerDeleteTodo } from "./tools/delete-todo.js";
import { registerGetNote } from "./tools/get-note.js";
import { registerListNotebooks } from "./tools/list-notebooks.js";
import { registerListTags } from "./tools/list-tags.js";
import { registerListTodos } from "./tools/list-todos.js";
import { registerListTrash } from "./tools/list-trash.js";
import { registerMoveNote } from "./tools/move-note.js";
import { registerRestoreFromTrash } from "./tools/restore-from-trash.js";
import { registerSearchNotes } from "./tools/search-notes.js";
import { registerTagNote } from "./tools/tag-note.js";
import { registerUntagNote } from "./tools/untag-note.js";
import { registerUpdateNote } from "./tools/update-note.js";
import { registerUpdateTodo } from "./tools/update-todo.js";

// Over stdio, stdout carries the JSON-RPC messages. Never console.log here;
// use console.error for anything you want to see in the harness's logs.

const config = configFromEnv();
const joplin = new JoplinClient(config);

// The version clients see comes from package.json, so a release only has to
// bump it in one place. package.json is one level up from dist/ both in the
// repo and in the published npm package (npm always ships it).
const { version } = createRequire(import.meta.url)("../package.json") as { version: string };

const server = new McpServer({ name: "maple-leaf", version });

registerListNotebooks(server, joplin);
registerCreateNotebook(server, joplin);
registerDeleteNotebook(server, joplin);
registerSearchNotes(server, joplin);
registerGetNote(server, joplin);
registerListTodos(server, joplin);
registerListTrash(server, joplin);
registerRestoreFromTrash(server, joplin);
registerListTags(server, joplin);
registerCreateNote(server, joplin);
registerUpdateNote(server, joplin);
registerCreateTodo(server, joplin);
registerUpdateTodo(server, joplin);
registerMoveNote(server, joplin);
registerTagNote(server, joplin);
registerUntagNote(server, joplin);
registerDeleteTag(server, joplin);
registerDeleteNote(server, joplin);
registerDeleteTodo(server, joplin);

const transport = new StdioServerTransport();
await server.connect(transport);
console.error("Maple Leaf MCP server running on stdio");

// Check Joplin once, after connecting so the harness isn't kept waiting.
// The result only goes to the logs: Joplin may be started later, and every
// tool call reports the same problem to the model if it's still there.
void joplin.checkConnection().then((problem) => {
  console.error(problem ? `Warning: ${problem}` : `Connected to Joplin at ${config.baseUrl}`);
});
