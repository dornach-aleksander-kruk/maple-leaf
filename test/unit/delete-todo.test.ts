import { describe, expect, it } from "vitest";
import { deleteTodoInputSchema } from "../../src/schemas/delete-todo-input.js";
import type { Todo } from "../../src/schemas/todo.js";
import { deleteTodoQuestion } from "../../src/tools/delete-todo.js";

const todo: Todo = {
  id: "1",
  title: "Renew cert",
  notebookId: "ops",
  notebookPath: "Work / Ops",
  due: "2026-12-10T09:00:00+01:00",
  completed: false,
  overdue: false,
  updatedTime: "2026-12-01T00:00:00.000Z",
};

describe("deleteTodoQuestion", () => {
  it("names the to-do, its notebook, that it's open and when it's due", () => {
    expect(deleteTodoQuestion(todo)).toBe(
      `Delete open to-do "Renew cert" from "Work / Ops", due 2026-12-10T09:00:00+01:00? ` +
        `It will be moved to Joplin's trash.`
    );
  });

  it("says done, and leaves the due part out when there's no due date", () => {
    expect(deleteTodoQuestion({ ...todo, completed: true, due: null })).toBe(
      `Delete done to-do "Renew cert" from "Work / Ops"? It will be moved to Joplin's trash.`
    );
  });
});

describe("deleteTodoInputSchema", () => {
  it("needs a non-blank to-do id", () => {
    expect(deleteTodoInputSchema.parse({ todoId: " t " })).toEqual({ todoId: "t" });
    expect(deleteTodoInputSchema.safeParse({ todoId: "  " }).success).toBe(false);
    expect(deleteTodoInputSchema.safeParse({}).success).toBe(false);
  });
});
