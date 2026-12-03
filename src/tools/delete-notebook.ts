import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { canConfirm, confirm } from "../confirm.js";
import type { JoplinClient } from "../joplin-client.js";
import { descendantIds, toNotebooks } from "../notebook-tree.js";
import { deleteNotebookInputSchema } from "../schemas/delete-notebook-input.js";
import {
  deleteNotebookResultSchema,
  type DeleteNotebookResult,
} from "../schemas/delete-notebook-result.js";

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`;

/** The first question, always asked. */
export function deleteQuestion(path: string, subNotebookCount: number): string {
  const subs = subNotebookCount ? ` and its ${plural(subNotebookCount, "sub-notebook")}` : "";
  return `Delete notebook "${path}"${subs}? It will be moved to Joplin's trash.`;
}

/** The second question, asked only when there are notes inside. */
export function notesQuestion(path: string, noteCount: number, subNotebookCount: number): string {
  const where = subNotebookCount ? " (counting its sub-notebooks)" : "";
  return (
    `Notebook "${path}" has ${plural(noteCount, "note")}${where}. ` +
    `Are you sure you want to delete it?`
  );
}

const errorResult = (text: string) => ({
  content: [{ type: "text" as const, text }],
  isError: true,
});

export function registerDeleteNotebook(server: McpServer, joplin: JoplinClient) {
  server.registerTool(
    "delete_notebook",
    {
      title: "Delete Notebook",
      description:
        "Move a notebook, with its sub-notebooks and notes, to Joplin's trash. " +
        "This tool always asks the user to confirm in a prompt of its own, and asks " +
        "a second time if the notebook has notes, so you can't skip the confirmation. " +
        "If the user says no, nothing is deleted: tell them so and don't retry. " +
        "Get the notebook id from list_notebooks.",
      inputSchema: deleteNotebookInputSchema,
      outputSchema: deleteNotebookResultSchema,
      annotations: {
        readOnlyHint: false,
        destructiveHint: true,
        idempotentHint: false,
        openWorldHint: false,
      },
    },
    async ({ notebookId }) => {
      try {
        // Without a way to ask the user, never delete.
        if (!canConfirm(server)) {
          return errorResult(
            "This app can't show confirmation prompts (MCP elicitation), so Maple Leaf " +
              "won't delete notebooks here. The user can delete it in Joplin instead."
          );
        }

        const folders = await joplin.listFolders();
        const notebook = toNotebooks(folders).find((n) => n.id === notebookId);
        if (!notebook) {
          return errorResult(
            `No notebook with id ${notebookId}. Call list_notebooks to get valid ids.`
          );
        }

        const subIds = descendantIds(folders, notebookId);
        const counts = await Promise.all(
          [notebookId, ...subIds].map((id) => joplin.countNotes(id))
        );
        const noteCount = counts.reduce((sum, n) => sum + n, 0);
        const subNotebookCount = subIds.length;

        const result = (deleted: boolean): DeleteNotebookResult => ({
          deleted,
          notebook,
          noteCount,
          subNotebookCount,
        });
        const notDeleted = () => ({
          content: [
            {
              type: "text" as const,
              text: `The user didn't confirm, so notebook "${notebook.path}" was not deleted.`,
            },
          ],
          structuredContent: result(false),
        });

        const yes = await confirm(
          server,
          deleteQuestion(notebook.path, subNotebookCount),
          "Yes, delete it"
        );
        if (!yes) return notDeleted();

        if (noteCount > 0) {
          const sure = await confirm(
            server,
            notesQuestion(notebook.path, noteCount, subNotebookCount),
            `Yes, delete it with ${plural(noteCount, "note")}`
          );
          if (!sure) return notDeleted();
        }

        await joplin.trashFolder(notebookId);

        const contents = [
          noteCount ? plural(noteCount, "note") : "",
          subNotebookCount ? plural(subNotebookCount, "sub-notebook") : "",
        ].filter(Boolean);
        return {
          content: [
            {
              type: "text",
              text:
                `Moved notebook "${notebook.path}"` +
                (contents.length ? ` with ${contents.join(" and ")}` : "") +
                ` to Joplin's trash. It can be restored from there.`,
            },
          ],
          structuredContent: result(true),
        };
      } catch (error) {
        return errorResult((error as Error).message);
      }
    }
  );
}
