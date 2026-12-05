import { z } from "zod";
import { noteSchema } from "./note.js";

// What update_note returns when it got as far as saving or asking the user.
export const updateNoteResultSchema = z.object({
  updated: z.boolean().describe("false when nothing changed or the user didn't confirm"),
  note: noteSchema.describe("The note as it is now"),
});

export type UpdateNoteResult = z.infer<typeof updateNoteResultSchema>;
