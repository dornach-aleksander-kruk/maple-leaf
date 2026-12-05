import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { JoplinClient } from "../joplin-client.js";
import { toNotebooks } from "../notebook-tree.js";
import { createTodoInputSchema } from "../schemas/create-todo-input.js";
import { todoSchema } from "../schemas/todo.js";
import { findTodoDuplicate, toDueTime, toTodo } from "../todos.js";
import { errorResult } from "../tool-result.js";

export function registerCreateTodo(server: McpServer, joplin: JoplinClient) {
  server.registerTool(
    "create_todo",
    {
      title: "Create To-do",
      description:
        "Add a task to Joplin as a to-do: a note with a checkbox the user ticks off when " +
        "it's done, optionally with a due date and time that Joplin reminds them of. Call " +
        "this when the user wants to remember to do something (\"remind me to…\", \"add a " +
        "task…\"); for knowledge to keep, use create_note instead. Call list_notebooks first " +
        "and pick the notebook that fits best. Tell the user the title, notebook and due " +
        "time. Won't add a to-do whose title is already used in that notebook by a note or " +
        "an open to-do: it returns an error with the existing one's id instead.",
      inputSchema: createTodoInputSchema,
      outputSchema: { todo: todoSchema },
      annotations: {
        readOnlyHint: false,
        destructiveHint: false, // only adds, never changes or removes anything
        idempotentHint: false,
        openWorldHint: false,
      },
    },
    async ({ title, body, notebookId, due }) => {
      try {
        const notebooks = toNotebooks(await joplin.listFolders());
        const notebook = notebooks.find((n) => n.id === notebookId);
        if (!notebook) {
          return errorResult(
            `No notebook with id ${notebookId}. Call list_notebooks to get valid ids.`
          );
        }

        // A model that retries a call it thinks failed would otherwise add
        // the same task twice.
        const existing = findTodoDuplicate(await joplin.listNotes(notebookId), title);
        if (existing) {
          const kind = existing.is_todo ? "An open to-do" : "A note";
          return errorResult(
            `${kind} "${existing.title}" already exists in "${notebook.path}" ` +
              `(id: ${existing.id}). If it's a different task, give it a different title.`
          );
        }

        const created = await joplin.createTodo(
          title,
          body,
          notebookId,
          due === undefined ? undefined : toDueTime(due)
        );
        const todo = toTodo(created, notebooks);
        const dueText = todo.due ? `, due ${todo.due}` : ", no due date";
        return {
          content: [
            {
              type: "text",
              text: `Created to-do "${todo.title}" in "${todo.notebookPath}"${dueText} (id: ${todo.id}).`,
            },
          ],
          structuredContent: { todo },
        };
      } catch (error) {
        return errorResult((error as Error).message);
      }
    }
  );
}
