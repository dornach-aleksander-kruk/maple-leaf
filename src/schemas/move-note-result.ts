import { z } from "zod";
import { noteSchema } from "./note.js";

// What move_note returns, whether the note moved or was already there.
export const moveNoteResultSchema = z.object({
  moved: z.boolean().describe("false when the note was already in that notebook"),
  note: noteSchema.describe("The note where it is now"),
  fromNotebookPath: z.string().describe("Full path of the notebook it was in before"),
});

export type MoveNoteResult = z.infer<typeof moveNoteResultSchema>;
