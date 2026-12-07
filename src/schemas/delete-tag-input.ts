import { z } from "zod";

// What the model passes to delete_tag.
export const deleteTagInputSchema = z.object({
  tag: z
    .string()
    .trim()
    .min(1, "Tag name can't be empty")
    .describe('Name of the tag to delete, e.g. "kafak", as list_tags shows it. Case doesn\'t matter'),
});

export type DeleteTagInput = z.infer<typeof deleteTagInputSchema>;
