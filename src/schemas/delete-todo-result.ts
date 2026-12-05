import { z } from "zod";
import { todoSchema } from "./todo.js";

// What delete_todo returns when it got as far as asking the user,
// whether they said yes or no.
export const deleteTodoResultSchema = z.object({
  deleted: z.boolean().describe("false when the user didn't confirm"),
  todo: todoSchema,
});

export type DeleteTodoResult = z.infer<typeof deleteTodoResultSchema>;
