import { z } from "zod";

// A tag as list_tags returns it. The note count tells the model which tags
// are really in use, so it can suggest an existing tag instead of a near
// duplicate, and skip tags nothing is tagged with any more.
export const tagSchema = z.object({
  id: z.string(),
  title: z.string(),
  noteCount: z
    .number()
    .describe("How many notes and to-dos have this tag, not counting those in the trash"),
});

export type Tag = z.infer<typeof tagSchema>;
