import { z } from "zod";

// A note as the tools return it: where it lives (with the notebook's full
// path, so the model can tell the user) but not its whole body.
export const noteSchema = z.object({
  id: z.string(),
  title: z.string(),
  notebookId: z.string(),
  notebookPath: z.string().describe('Full path of the notebook, e.g. "Backend / Kafka"'),
  updatedTime: z.string().describe("When the note last changed, ISO 8601"),
});

export type Note = z.infer<typeof noteSchema>;
