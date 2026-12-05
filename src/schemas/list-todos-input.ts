import { z } from "zod";

// What the model passes to list_todos. Everything is optional: with no
// arguments it lists every open to-do, which answers "what do I have to do?".
export const listTodosInputSchema = z.object({
  status: z
    .enum(["open", "done", "all"])
    .default("open")
    .describe('"open" (default) for what\'s left to do, "done" for ticked-off ones, or "all"'),
  notebookId: z
    .string()
    .trim()
    .min(1)
    .optional()
    .describe(
      "Only to-dos in this notebook and its sub-notebooks (id from list_notebooks). " +
        "Leave out for all notebooks."
    ),
  dueBefore: z.iso
    .datetime({ local: true, offset: true })
    .optional()
    .describe(
      "Only to-dos due before this time, ISO 8601 date and time, e.g. " +
        '"2026-12-14T00:00" (user\'s local time) for "this week". Overdue ones are ' +
        "included; to-dos with no due date are not. Leave out for any due date."
    ),
  limit: z
    .number()
    .int()
    .min(1)
    .max(100)
    .default(50)
    .describe("Most to-dos to return, 1-100 (default 50)"),
});

export type ListTodosInput = z.infer<typeof listTodosInputSchema>;
