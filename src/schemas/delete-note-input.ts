import { z } from "zod";

// What the model passes to delete_note.
export const deleteNoteInputSchema = z.object({
  noteId: z
    .string()
    .trim()
    .min(1, "Note id can't be empty")
    .describe("Id of the note to delete, from search_notes"),
});

export type DeleteNoteInput = z.infer<typeof deleteNoteInputSchema>;
