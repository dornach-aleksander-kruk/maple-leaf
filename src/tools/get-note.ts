import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { EMPTY_NOTE } from "../constants.js";
import type { JoplinClient } from "../joplin-client.js";
import { toNotebooks } from "../notebook-tree.js";
import { toNote } from "../notes.js";
import { getNoteInputSchema } from "../schemas/get-note-input.js";
import { getNoteResultSchema, type GetNoteResult } from "../schemas/get-note-result.js";
import type { Note } from "../schemas/note.js";
import { errorResult } from "../tool-result.js";

/**
 * Plain text for the model: a header saying which note this is and where it
 * lives, then the body as it is. The body isn't reformatted, so Markdown
 * like checklists (`- [ ]`) and code blocks reach the model unchanged.
 */
export function formatNote(note: Note, body: string): string {
  const header =
    `# ${note.title}\n` +
    `Notebook: ${note.notebookPath} | updated ${note.updatedTime.slice(0, 10)} | id: ${note.id}`;
  return `${header}\n\n${body.trim() ? body : EMPTY_NOTE}`;
}

export function registerGetNote(server: McpServer, joplin: JoplinClient) {
  server.registerTool(
    "get_note",
    {
      title: "Get Note",
      description:
        "Read one Joplin note in full: its title, notebook and whole Markdown body. " +
        "Call this when the user asks what's in a note (e.g. their to-do list), or when " +
        "a search_notes excerpt isn't enough to answer. Get the note id from search_notes. " +
        "Notes can hold private data like passwords; only repeat what the user asked for.",
      inputSchema: getNoteInputSchema,
      outputSchema: getNoteResultSchema,
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async ({ noteId }) => {
      try {
        const [joplinNote, folders] = await Promise.all([
          joplin.getNote(noteId),
          joplin.listFolders(),
        ]);
        if (!joplinNote) {
          return errorResult(`No note with id ${noteId}. Call search_notes to get valid ids.`);
        }

        const note = toNote(joplinNote, toNotebooks(folders));
        const body = joplinNote.body ?? "";
        const result: GetNoteResult = { note, body };
        return {
          content: [{ type: "text", text: formatNote(note, body) }],
          structuredContent: result,
        };
      } catch (error) {
        return errorResult((error as Error).message);
      }
    }
  );
}
