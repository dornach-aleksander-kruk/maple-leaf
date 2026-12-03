import { z } from "zod";

// What the model passes to create_notebook. The descriptions end up in the
// tool's JSON schema, so they're written for the model.
export const createNotebookInputSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, "Title can't be empty")
    .max(255)
    .describe('Name of the new notebook, e.g. "Kafka"'),
  parentId: z
    .string()
    .trim()
    .min(1)
    .optional()
    .describe(
      "Id of the notebook to create it in, from list_notebooks. Leave out for a top-level notebook."
    ),
});

export type CreateNotebookInput = z.infer<typeof createNotebookInputSchema>;
