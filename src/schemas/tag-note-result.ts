import { z } from "zod";

// What tag_note returns. created is separate from added so the model can
// tell the user a brand-new tag appeared (maybe a near duplicate of one
// they already have).
export const tagNoteResultSchema = z.object({
  noteId: z.string(),
  noteTitle: z.string(),
  added: z.array(z.string()).describe("Tags put on the note by this call, new ones included"),
  created: z.array(z.string()).describe("Tags that didn't exist before and were created"),
  alreadyThere: z.array(z.string()).describe("Requested tags the note already had"),
  tags: z.array(z.string()).describe("All the note's tags now, A-Z"),
});

export type TagNoteResult = z.infer<typeof tagNoteResultSchema>;
