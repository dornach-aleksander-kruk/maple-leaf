import { z } from "zod";

// What the model passes to list_trash.
export const listTrashInputSchema = z.object({
  limit: z
    .number()
    .int()
    .min(1)
    .max(100)
    .default(50)
    .describe("Most items to return, 1-100 (default 50), newest first"),
});

export type ListTrashInput = z.infer<typeof listTrashInputSchema>;
