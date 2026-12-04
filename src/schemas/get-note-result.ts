import { z } from "zod";
import { noteSchema } from "./note.js";

// What get_note returns: the note's place, like the other tools, plus its
// whole body, which search_notes only gives an excerpt of.
export const getNoteResultSchema = z.object({
  note: noteSchema,
  body: z.string().describe("The whole note in Markdown, exactly as saved"),
});

export type GetNoteResult = z.infer<typeof getNoteResultSchema>;
