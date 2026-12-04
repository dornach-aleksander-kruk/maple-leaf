import { z } from "zod";
import { noteSchema } from "./note.js";

// A search_notes result: the note plus, for a search, a short piece of its
// body, so the model can tell which note is the right one without reading
// them all. Listing a notebook leaves the excerpt out: there's no match to
// show, and a hundred excerpts would fill the model's context for nothing.
export const foundNoteSchema = noteSchema.extend({
  excerpt: z
    .string()
    .optional()
    .describe(
      "Only for a search: a short piece of the body around the first match " +
        "(or its start, when the title matched), whitespace collapsed"
    ),
});

export type FoundNote = z.infer<typeof foundNoteSchema>;
