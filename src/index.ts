#!/usr/bin/env node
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

const joplin = new JoplinClient(configFromEnv());

const server = new McpServer({
  name: "maple-leaf",
  version: "0.1.0",
});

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
