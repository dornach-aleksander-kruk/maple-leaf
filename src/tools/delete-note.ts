import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { canConfirm, confirm } from "../confirm.js";
import type { JoplinClient } from "../joplin-client.js";
import { toNotebooks } from "../notebook-tree.js";
import { toNote } from "../notes.js";
import { deleteNoteInputSchema } from "../schemas/delete-note-input.js";
import { deleteNoteResultSchema, type DeleteNoteResult } from "../schemas/delete-note-result.js";
import { errorResult } from "../tool-result.js";

/**
 * The question shown to the user. It names the notebook too, because two
 * notes in different notebooks can share a title.
 */
export function deleteNoteQuestion(title: string, notebookPath: string): string {
  return `Delete note "${title}" from "${notebookPath}"? It will be moved to Joplin's trash.`;
}

export function registerDeleteNote(server: McpServer, joplin: JoplinClient) {
  server.registerTool(
    "delete_note",
    {
      title: "Delete Note",
      description:
        "Move a note to Joplin's trash. This tool always asks the user to confirm in a " +
        "prompt of its own, so you can't skip the confirmation. If the user says no, " +
        "nothing is deleted: tell them so and don't retry. Get the note id from " +
        "search_notes, and make sure it's the right note (two notes can share a title).",
      inputSchema: deleteNoteInputSchema,
      outputSchema: deleteNoteResultSchema,
      annotations: {
        readOnlyHint: false,
        destructiveHint: true,
        idempotentHint: false,
        openWorldHint: false,
      },
    },
    async ({ noteId }) => {
      try {
        // Without a way to ask the user, never delete.
        if (!canConfirm(server)) {
          return errorResult(
            "This app can't show confirmation prompts (MCP elicitation), so Maple Leaf " +
              "won't delete notes here. The user can delete it in Joplin instead."
          );
        }

        const [joplinNote, folders] = await Promise.all([
          joplin.getNote(noteId),
          joplin.listFolders(),
        ]);
        if (!joplinNote) {
          return errorResult(`No note with id ${noteId}. Call search_notes to get valid ids.`);
        }
        const note = toNote(joplinNote, toNotebooks(folders));
        const where = `"${note.title}" from "${note.notebookPath}"`;

        // A single question is enough here: unlike a notebook, a note holds
        // no other notes, so there's nothing more to warn about.
        const yes = await confirm(
          server,
          deleteNoteQuestion(note.title, note.notebookPath),
          "Yes, delete it"
        );
        if (!yes) {
          const result: DeleteNoteResult = { deleted: false, note };
          return {
            content: [
              { type: "text", text: `The user didn't confirm, so note ${where} was not deleted.` },
            ],
            structuredContent: result,
          };
        }

        await joplin.trashNote(noteId);

        const result: DeleteNoteResult = { deleted: true, note };
        return {
          content: [
            {
              type: "text",
              text: `Moved note ${where} to Joplin's trash. It can be restored from there.`,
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
