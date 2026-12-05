import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { canConfirm, confirm } from "../confirm.js";
import type { JoplinClient } from "../joplin-client.js";
import { toNotebooks } from "../notebook-tree.js";
import { deleteTodoInputSchema } from "../schemas/delete-todo-input.js";
import { deleteTodoResultSchema, type DeleteTodoResult } from "../schemas/delete-todo-result.js";
import type { Todo } from "../schemas/todo.js";
import { toTodo } from "../todos.js";
import { errorResult } from "../tool-result.js";

/**
 * The question shown to the user. Besides the title and notebook (two
 * to-dos can share a title in different notebooks) it says whether the
 * to-do is still open and when it's due: deleting an open task by mistake
 * loses a reminder, so that's worth a second look.
 */
export function deleteTodoQuestion(todo: Todo): string {
  const state = todo.completed ? "done" : "open";
  const due = todo.due ? `, due ${todo.due}` : "";
  return (
    `Delete ${state} to-do "${todo.title}" from "${todo.notebookPath}"${due}? ` +
    `It will be moved to Joplin's trash.`
  );
}

export function registerDeleteTodo(server: McpServer, joplin: JoplinClient) {
  server.registerTool(
    "delete_todo",
    {
      title: "Delete To-do",
      description:
        "Move a Joplin to-do to the trash, when the user doesn't need the task anymore " +
        "(not when it's done: tick it off with update_todo instead, unless the user asks " +
        "to delete it). This tool always asks the user to confirm in a prompt of its own, " +
        "so you can't skip the confirmation. If the user says no, nothing is deleted: tell " +
        "them so and don't retry. Get the id from list_todos.",
      inputSchema: deleteTodoInputSchema,
      outputSchema: deleteTodoResultSchema,
      annotations: {
        readOnlyHint: false,
        destructiveHint: true,
        idempotentHint: false,
        openWorldHint: false,
      },
    },
    async ({ todoId }) => {
      try {
        // Without a way to ask the user, never delete.
        if (!canConfirm(server)) {
          return errorResult(
            "This app can't show confirmation prompts (MCP elicitation), so Maple Leaf " +
              "won't delete to-dos here. The user can delete it in Joplin instead."
          );
        }

        const [note, folders] = await Promise.all([joplin.getNote(todoId), joplin.listFolders()]);
        if (!note) {
          return errorResult(`No to-do with id ${todoId}. Call list_todos to get valid ids.`);
        }
        // Checked before asking, so the user is never asked about the wrong thing.
        if (!note.is_todo) {
          return errorResult(
            `"${note.title}" (id: ${todoId}) is a note, not a to-do. Use delete_note for notes.`
          );
        }
        const todo = toTodo(note, toNotebooks(folders));
        const where = `"${todo.title}" from "${todo.notebookPath}"`;

        // A single question is enough: a to-do holds no other notes.
        const yes = await confirm(server, deleteTodoQuestion(todo), "Yes, delete it");
        if (!yes) {
          const result: DeleteTodoResult = { deleted: false, todo };
          return {
            content: [
              { type: "text", text: `The user didn't confirm, so to-do ${where} was not deleted.` },
            ],
            structuredContent: result,
          };
        }

        await joplin.trashNote(todoId);

        const result: DeleteTodoResult = { deleted: true, todo };
        return {
          content: [
            {
              type: "text",
              text: `Moved to-do ${where} to Joplin's trash. It can be restored from there.`,
            },
          ],
          structuredContent: result,
        };
      } catch (error) {
        return errorResult((error as Error).message);
      }
    }
  );
}
