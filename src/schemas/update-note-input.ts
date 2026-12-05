import { z } from "zod";

// What the model passes to update_note. Which combinations make sense
// (one way of changing the body at most, find together with replaceWith)
// is checked by the tool: a zod refinement wouldn't show up in the JSON
// schema the model sees anyway.
export const updateNoteInputSchema = z.object({
  noteId: z
    .string()
    .trim()
    .min(1, "Note id can't be empty")
    .describe("Id of the note, from search_notes or get_note"),
  title: z
    .string()
    .trim()
    .min(1, "Title can't be empty")
    .max(255)
    .optional()
    .describe("New title; leave out to keep it"),
  append: z
    .string()
    .min(1)
    .optional()
    .describe(
      "Markdown to add at the end of the body, on a new line. Start it with an empty " +
        "line (\\n) if it should be a separate paragraph rather than continue a list."
    ),
  find: z
    .string()
    .min(1)
    .optional()
    .describe(
      "Exact text in the body to replace (copy it from get_note). Must occur exactly " +
        "once; include more surrounding text if it's ambiguous. Use with replaceWith."
    ),
  replaceWith: z
    .string()
    .optional()
    .describe('What to put in place of find; "" removes it'),
  body: z
    .string()
    .optional()
    .describe(
      "The whole new body, replacing everything. The user is asked to confirm first, " +
        "because the old text is lost. Prefer append or find/replaceWith for small changes."
    ),
  expectedUpdatedTime: z
    .string()
    .optional()
    .describe(
      "The note's updatedTime from when you read it (get_note). If the note changed " +
        "since, e.g. the user edited it in Joplin, nothing is saved and you get an error."
    ),
});

export type UpdateNoteInput = z.infer<typeof updateNoteInputSchema>;
