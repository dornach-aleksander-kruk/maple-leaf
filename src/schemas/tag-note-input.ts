import { z } from "zod";
import { MAX_TAGS_PER_CALL } from "../constants.js";

// What the model passes to tag_note.
export const tagNoteInputSchema = z.object({
  noteId: z
    .string()
    .trim()
    .min(1, "Note id can't be empty")
    .describe("Id of the note or to-do to tag, from search_notes, list_todos or create_note"),
  tags: z
    .array(z.string().trim().min(1, "A tag name can't be empty"))
    .min(1, "Give at least one tag")
    .max(MAX_TAGS_PER_CALL)
    .describe(
      'Tag names to put on the note, e.g. ["kafka", "backend"]. Case doesn\'t matter; ' +
        "a tag that doesn't exist yet is created"
    ),
});

export type TagNoteInput = z.infer<typeof tagNoteInputSchema>;
