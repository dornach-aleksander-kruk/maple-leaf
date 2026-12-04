import { z } from "zod";

// What the model passes to move_note.
export const moveNoteInputSchema = z.object({
  noteId: z
    .string()
    .trim()
    .min(1, "Note id can't be empty")
    .describe("Id of the note to move, from search_notes"),
  notebookId: z
    .string()
    .trim()
    .min(1, "Notebook id can't be empty")
    .describe("Id of the notebook to move it to, from list_notebooks"),
});

export type MoveNoteInput = z.infer<typeof moveNoteInputSchema>;
