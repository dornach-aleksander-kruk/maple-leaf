import { z } from "zod";
import { noteSchema } from "./note.js";

// A search_notes result: the note plus a short piece of its body, so the
// model can tell which note is the right one without reading them all.
export const foundNoteSchema = noteSchema.extend({
  excerpt: z
    .string()
    .describe("A short piece of the body around the first match (or its start), whitespace collapsed"),
});

export type FoundNote = z.infer<typeof foundNoteSchema>;
