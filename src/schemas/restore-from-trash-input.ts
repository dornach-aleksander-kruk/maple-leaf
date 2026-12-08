import { z } from "zod";

// What the model passes to restore_from_trash.
export const restoreFromTrashInputSchema = z.object({
  itemId: z
    .string()
    .trim()
    .min(1, "Item id can't be empty")
    .describe("Id of the notebook, note or to-do to restore, from list_trash"),
});

export type RestoreFromTrashInput = z.infer<typeof restoreFromTrashInputSchema>;
