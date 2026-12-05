import { z } from "zod";

// What the model passes to delete_todo.
export const deleteTodoInputSchema = z.object({
  todoId: z
    .string()
    .trim()
    .min(1, "To-do id can't be empty")
    .describe("Id of the to-do to delete, from list_todos"),
});

export type DeleteTodoInput = z.infer<typeof deleteTodoInputSchema>;
