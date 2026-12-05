import { z } from "zod";

// A to-do as the tools return it: where it lives, when it's due and
// whether it's done, but not its body.
export const todoSchema = z.object({
  id: z.string(),
  title: z.string(),
  notebookId: z.string(),
  notebookPath: z.string().describe('Full path of the notebook, e.g. "Backend / Kafka"'),
  due: z
    .string()
    .nullable()
    .describe("When it's due, ISO 8601 in the user's local time zone, or null for no due date"),
  completed: z.boolean(),
  overdue: z.boolean().describe("Open and its due time has passed"),
  updatedTime: z.string().describe("When the to-do last changed, ISO 8601"),
});

export type Todo = z.infer<typeof todoSchema>;
