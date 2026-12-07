import { z } from "zod";

// What delete_tag returns when it got as far as asking the user,
// whether they said yes or no.
export const deleteTagResultSchema = z.object({
  deleted: z.boolean().describe("false when the user didn't confirm"),
  tag: z.object({ id: z.string(), title: z.string() }),
});

export type DeleteTagResult = z.infer<typeof deleteTagResultSchema>;
