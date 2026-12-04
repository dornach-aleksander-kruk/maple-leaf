import { z } from "zod";
import { noteSchema } from "./note.js";

// What delete_note returns when it got as far as asking the user,
// whether they said yes or no.
export const deleteNoteResultSchema = z.object({
  deleted: z.boolean().describe("false when the user didn't confirm"),
  note: noteSchema,
});

export type DeleteNoteResult = z.infer<typeof deleteNoteResultSchema>;
