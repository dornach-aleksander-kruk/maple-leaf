import { z } from "zod";
import { MAX_TAGS_PER_CALL } from "../constants.js";

// What the model passes to untag_note.
export const untagNoteInputSchema = z.object({
  noteId: z
    .string()
    .trim()
    .min(1, "Note id can't be empty")
    .describe("Id of the note or to-do, from search_notes or list_todos"),
  tags: z
    .array(z.string().trim().min(1, "A tag name can't be empty"))
    .min(1, "Give at least one tag")
    .max(MAX_TAGS_PER_CALL)
    .describe('Tag names to take off the note, e.g. ["draft"]. Case doesn\'t matter'),
});

export type UntagNoteInput = z.infer<typeof untagNoteInputSchema>;
