import { z } from "zod";

// What untag_note returns.
export const untagNoteResultSchema = z.object({
  noteId: z.string(),
  noteTitle: z.string(),
  removed: z.array(z.string()).describe("Tags taken off the note by this call"),
  notOnNote: z.array(z.string()).describe("Requested tags the note didn't have"),
  tags: z.array(z.string()).describe("All the note's tags now, A-Z"),
});

export type UntagNoteResult = z.infer<typeof untagNoteResultSchema>;
