import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { JoplinClient } from "../joplin-client.js";
import { descendantIds, toNotebooks } from "../notebook-tree.js";
import { listTodosInputSchema } from "../schemas/list-todos-input.js";
import { todoSchema, type Todo } from "../schemas/todo.js";
import { toLocalIso } from "../time.js";
import { byDue, filterTodos, toDueTime, toTodo } from "../todos.js";
import { errorResult, plural } from "../tool-result.js";

/**
 * Plain-text list for the model: a checkbox like in Joplin, then where the
 * to-do lives and when it's due. The current time goes on top because the
 * model often doesn't know it, and needs it to say "due tomorrow" or to
 * work out "this week" for the next call.
 */
export function formatTodos(todos: Todo[], hasMore: boolean, now: string): string {
  const header = `Now: ${now}.`;
  if (todos.length === 0) return `${header}\nNo to-dos found.`;

  const lines = todos.map((t) => {
    const box = t.completed ? "[x]" : "[ ]";
    const due = t.due ? `, due ${t.due}${t.overdue ? " (OVERDUE)" : ""}` : "";
    return `- ${box} ${t.title} (id: ${t.id}) in ${t.notebookPath}${due}`;
  });
  const more = hasMore ? "\nThere are more. Pick a notebook, set dueBefore, or raise the limit." : "";
  return `${header}\n${plural(todos.length, "to-do")}:\n${lines.join("\n")}${more}`;
}

export function registerListTodos(server: McpServer, joplin: JoplinClient) {
  server.registerTool(
    "list_todos",
    {
      title: "List To-dos",
      description:
        "List the user's Joplin to-dos (tasks with a checkbox), soonest due first, with " +
        "their notebook, due time and whether they're done or overdue. Call this when the " +
        "user asks what they have to do, what's due (today, this week) or overdue, or " +
        "to find a to-do's id. With no arguments it lists every open to-do. The result " +
        "starts with the current time, so you can tell the user how soon things are due. " +
        "To-dos in the trash aren't listed. For notes, or to search by words, use search_notes.",
      inputSchema: listTodosInputSchema,
      outputSchema: { todos: z.array(todoSchema), hasMore: z.boolean(), now: z.string() },
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async ({ status, notebookId, dueBefore, limit }) => {
      try {
        const folders = await joplin.listFolders();
        const notebooks = toNotebooks(folders);
        if (notebookId && !notebooks.some((n) => n.id === notebookId)) {
          return errorResult(
            `No notebook with id ${notebookId}. Call list_notebooks to get valid ids.`
          );
        }

        // One clock reading for the whole answer, so "overdue" and "Now:" agree.
        const nowMs = Date.now();
        const found = filterTodos(await joplin.listTodos(), {
          status,
          notebookIds: notebookId
            ? new Set([notebookId, ...descendantIds(folders, notebookId)])
            : undefined,
          dueBefore: dueBefore === undefined ? undefined : toDueTime(dueBefore),
        }).sort(byDue);

        const todos = found.slice(0, limit).map((t) => toTodo(t, notebooks, nowMs));
        const hasMore = found.length > limit;
        const now = toLocalIso(nowMs);
        return {
          content: [{ type: "text", text: formatTodos(todos, hasMore, now) }],
          structuredContent: { todos, hasMore, now },
        };
      } catch (error) {
        return errorResult((error as Error).message);
      }
    }
  );
}
