import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { JoplinClient } from "../joplin-client.js";
import { toNotebooks } from "../notebook-tree.js";
import { todoSchema } from "../schemas/todo.js";
import { updateTodoInputSchema } from "../schemas/update-todo-input.js";
import { describeChanges, findTodoDuplicate, todoChanges, toTodo } from "../todos.js";
import { errorResult } from "../tool-result.js";

export function registerUpdateTodo(server: McpServer, joplin: JoplinClient) {
  server.registerTool(
    "update_todo",
    {
      title: "Update To-do",
      description:
        "Change a Joplin to-do: tick it off as done (or reopen it), move or remove its due " +
        "date, or rename it. Call this when the user says they did a task, wants to " +
        "postpone it, or wants it called something else. Get the id from list_todos. " +
        "Pass only what changes. The answer says what changed, with the old values, so " +
        "tell the user and you can undo a mistake. To edit the to-do's body, this isn't the tool.",
      inputSchema: updateTodoInputSchema,
      outputSchema: { todo: todoSchema },
      annotations: {
        readOnlyHint: false,
        // Changes are small and the old values come back in the answer, so
        // nothing is lost that can't be set back.
        destructiveHint: false,
        // Asking for the same state twice changes nothing the second time.
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async ({ todoId, completed, due, title }) => {
      try {
        if (completed === undefined && due === undefined && title === undefined) {
          return errorResult("Nothing to change. Pass completed, due, title, or several of them.");
        }

        const current = await joplin.getNote(todoId);
        if (!current) {
          return errorResult(`No to-do with id ${todoId}. Call list_todos to get valid ids.`);
        }
        if (!current.is_todo) {
          return errorResult(
            `"${current.title}" (id: ${todoId}) is a note, not a to-do. Only to-dos can be updated here.`
          );
        }

        const notebooks = toNotebooks(await joplin.listFolders());
        const before = toTodo(current, notebooks);

        if (title !== undefined) {
          const clash = findTodoDuplicate(await joplin.listNotes(current.parent_id), title, todoId);
          if (clash) {
            const kind = clash.is_todo ? "An open to-do" : "A note";
            return errorResult(
              `${kind} "${clash.title}" already exists in "${before.notebookPath}" ` +
                `(id: ${clash.id}). Pick a different title.`
            );
          }
        }

        const changes = todoChanges(current, { completed, due, title });
        // Nothing really changes (e.g. ticking off a to-do that's done):
        // skip the write, so Joplin doesn't bump updated_time for nothing.
        const after =
          Object.keys(changes).length === 0
            ? before
            : toTodo(await joplin.updateTodo(todoId, changes), notebooks);

        const what = describeChanges(before, after);
        const summary = what.length ? what.join(", ") : "nothing changed, it was already like that";
        return {
          content: [
            {
              type: "text",
              text: `To-do "${after.title}" in "${after.notebookPath}" (id: ${after.id}): ${summary}.`,
            },
          ],
          structuredContent: { todo: after },
        };
      } catch (error) {
        return errorResult((error as Error).message);
      }
    }
  );
}
