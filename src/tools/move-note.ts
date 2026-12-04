import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { JoplinClient } from "../joplin-client.js";
import { toNotebooks } from "../notebook-tree.js";
import { toNote } from "../notes.js";
import { moveNoteInputSchema } from "../schemas/move-note-input.js";
import { moveNoteResultSchema, type MoveNoteResult } from "../schemas/move-note-result.js";
import { errorResult } from "../tool-result.js";

/** What the model reads back, e.g. `Moved note "Topics" from "Inbox" to "Backend / Kafka".` */
export function moveSummary({ moved, note, fromNotebookPath }: MoveNoteResult): string {
  return moved
    ? `Moved note "${note.title}" from "${fromNotebookPath}" to "${note.notebookPath}".`
    : `Note "${note.title}" is already in "${note.notebookPath}", nothing to move.`;
}

export function registerMoveNote(server: McpServer, joplin: JoplinClient) {
  server.registerTool(
    "move_note",
    {
      title: "Move Note",
      description:
        "Move a note to another notebook, e.g. to tidy up notes saved in the wrong place " +
        "or to sort an inbox. Get the note id from search_notes and the notebook id from " +
        "list_notebooks (create_notebook if none fits). Only the notebook changes; the " +
        "note's content stays as it is. Tell the user where the note was and where it is now.",
      inputSchema: moveNoteInputSchema,
      outputSchema: moveNoteResultSchema,
      annotations: {
        readOnlyHint: false,
        destructiveHint: false, // can be undone by moving it back
        idempotentHint: true, // moving it to the same place again changes nothing
        openWorldHint: false,
      },
    },
    async ({ noteId, notebookId }) => {
      try {
        const [joplinNote, folders] = await Promise.all([
          joplin.getNote(noteId),
          joplin.listFolders(),
        ]);
        if (!joplinNote) {
          return errorResult(`No note with id ${noteId}. Call search_notes to get valid ids.`);
        }
        const notebooks = toNotebooks(folders);
        // Joplin would happily move the note into a notebook that doesn't
        // exist, where nobody would ever see it again, so check first.
        if (!notebooks.some((n) => n.id === notebookId)) {
          return errorResult(
            `No notebook with id ${notebookId}. Call list_notebooks to get valid ids.`
          );
        }

        const from = toNote(joplinNote, notebooks);
        const moved = joplinNote.parent_id !== notebookId;
        const note = moved ? toNote(await joplin.moveNote(noteId, notebookId), notebooks) : from;

        const result: MoveNoteResult = { moved, note, fromNotebookPath: from.notebookPath };
        return {
          content: [{ type: "text", text: moveSummary(result) }],
          structuredContent: result,
        };
      } catch (error) {
        return errorResult((error as Error).message);
      }
    }
  );
}
