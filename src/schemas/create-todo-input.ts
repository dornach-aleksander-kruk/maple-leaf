import { z } from "zod";

// What the model passes to create_todo.
export const createTodoInputSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, "Title can't be empty")
    .max(255)
    .describe('What has to be done, e.g. "Renew the TLS certificate"'),
  body: z
    .string()
    .default("")
    .describe("Details in Markdown (links, steps, a checklist). Can be left out."),
  notebookId: z
    .string()
    .trim()
    .min(1, "Notebook id can't be empty")
    .describe("Id of the notebook to save it in, from list_notebooks"),
  // A date and time, not just a date: Joplin's reminder fires at the due
  // moment, so "the 10th" alone would mean midnight. Without an offset the
  // time is the user's local time (the server runs on their machine).
  due: z.iso
    .datetime({ local: true, offset: true })
    .optional()
    .describe(
      'When it\'s due, ISO 8601 date and time, e.g. "2026-12-10T09:00" (user\'s local time) ' +
        'or "2026-12-10T09:00+01:00". Joplin reminds the user then. Leave out for no due date.'
    ),
});

export type CreateTodoInput = z.infer<typeof createTodoInputSchema>;
