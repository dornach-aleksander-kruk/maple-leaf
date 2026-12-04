import { z } from "zod";

// What the model passes to get_note.
export const getNoteInputSchema = z.object({
  noteId: z
    .string()
    .trim()
    .min(1, "Note id can't be empty")
    .describe("Id of the note to read, from search_notes"),
});

export type GetNoteInput = z.infer<typeof getNoteInputSchema>;
