import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { JoplinClient } from "../joplin-client.js";
import { toNotebooks } from "../notebook-tree.js";
import { findSameTitle, toNote } from "../notes.js";
import { createNoteInputSchema } from "../schemas/create-note-input.js";
import { noteSchema } from "../schemas/note.js";
import { errorResult } from "../tool-result.js";

export function registerCreateNote(server: McpServer, joplin: JoplinClient) {
  server.registerTool(
    "create_note",
    {
      title: "Create Note",
      description:
        "Save a new note with a Markdown body in a Joplin notebook. Call list_notebooks " +
        "first and pick the notebook that fits the topic best (create_notebook if none " +
        "does); if the user may already have a note on it, check with search_notes. " +
        "Tell the user the note's title and which notebook you saved it in. " +
        "Won't create a second note with the same title in the same notebook: it returns " +
        "an error with the existing note's id instead.",
      inputSchema: createNoteInputSchema,
      outputSchema: { note: noteSchema },
      annotations: {
        readOnlyHint: false,
        destructiveHint: false, // only adds, never changes or removes anything
        idempotentHint: false,
        openWorldHint: false,
      },
    },
    async ({ title, body, notebookId }) => {
      try {
        const notebooks = toNotebooks(await joplin.listFolders());
        const notebook = notebooks.find((n) => n.id === notebookId);
        if (!notebook) {
          return errorResult(
            `No notebook with id ${notebookId}. Call list_notebooks to get valid ids.`
          );
        }

        // A model that retries a call it thinks failed would otherwise save
        // the same note twice.
        const existing = findSameTitle(await joplin.listNotes(notebookId), title);
        if (existing) {
          return errorResult(
            `Note "${existing.title}" already exists in "${notebook.path}" (id: ${existing.id}). ` +
              `If it's a different note, give it a different title.`
          );
        }

        const note = toNote(await joplin.createNote(title, body, notebookId), notebooks);
        return {
          content: [
            {
              type: "text",
              text: `Created note "${note.title}" in "${note.notebookPath}" (id: ${note.id}).`,
            },
          ],
          structuredContent: { note },
        };
      } catch (error) {
        return errorResult((error as Error).message);
      }
    }
  );
}
