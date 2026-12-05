import { z } from "zod";

// What the model passes to update_todo. Every change is optional, but at
// least one is needed; the tool checks that, because a zod refinement would
// not show up in the JSON schema the model sees anyway.
export const updateTodoInputSchema = z.object({
  todoId: z
    .string()
    .trim()
    .min(1, "To-do id can't be empty")
    .describe("Id of the to-do, from list_todos or create_todo"),
  completed: z
    .boolean()
    .optional()
    .describe("true to tick it off as done, false to reopen it"),
  // null and "left out" mean different things here: null removes the due
  // date, left out keeps it as it is.
  due: z.iso
    .datetime({ local: true, offset: true })
    .nullable()
    .optional()
    .describe(
      'New due time, ISO 8601 date and time, e.g. "2026-12-10T09:00" (user\'s local time). ' +
        "null removes the due date; leave out to keep it."
    ),
  title: z
    .string()
    .trim()
    .min(1, "Title can't be empty")
    .max(255)
    .optional()
    .describe("New title; leave out to keep it"),
});

export type UpdateTodoInput = z.infer<typeof updateTodoInputSchema>;
