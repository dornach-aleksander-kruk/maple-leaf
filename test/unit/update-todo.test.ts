import { describe, expect, it } from "vitest";
import type { JoplinNote } from "../../src/interfaces/joplin-note.js";
import { updateTodoInputSchema } from "../../src/schemas/update-todo-input.js";
import type { Todo } from "../../src/schemas/todo.js";
import { describeChanges, findTodoDuplicate, todoChanges } from "../../src/todos.js";

const NOW = Date.UTC(2026, 11, 5, 12);
const DUE = Date.UTC(2026, 11, 10, 8);

const current: JoplinNote = {
  id: "1",
  title: "Renew cert",
  parent_id: "ops",
  updated_time: 0,
  is_todo: 1,
  todo_due: DUE,
  todo_completed: 0,
};

describe("updateTodoInputSchema", () => {
  it("keeps null for the due date apart from leaving it out", () => {
    expect(updateTodoInputSchema.parse({ todoId: "1", due: null })).toEqual({ todoId: "1", due: null });
    expect(updateTodoInputSchema.parse({ todoId: "1" })).toEqual({ todoId: "1" });
  });

  it("rejects a blank title, a due date without a time or a missing id", () => {
    expect(updateTodoInputSchema.safeParse({ todoId: "1", title: "  " }).success).toBe(false);
    expect(updateTodoInputSchema.safeParse({ todoId: "1", due: "2026-12-10" }).success).toBe(false);
    expect(updateTodoInputSchema.safeParse({ completed: true }).success).toBe(false);
  });
});

describe("todoChanges", () => {
  it("ticks off with the current time and reopens with 0", () => {
    expect(todoChanges(current, { completed: true }, NOW)).toEqual({ todo_completed: NOW });
    expect(todoChanges({ ...current, todo_completed: 5 }, { completed: false }, NOW)).toEqual({
      todo_completed: 0,
    });
  });

  it("keeps the original completion time when ticking off a done to-do again", () => {
    expect(todoChanges({ ...current, todo_completed: 5 }, { completed: true }, NOW)).toEqual({});
  });

  it("moves the due date, or removes it with null", () => {
    expect(todoChanges(current, { due: "2026-12-12T09:00:00Z" })).toEqual({
      todo_due: Date.UTC(2026, 11, 12, 9),
    });
    expect(todoChanges(current, { due: null })).toEqual({ todo_due: 0 });
  });

  it("sends nothing for values that are already like that", () => {
    expect(
      todoChanges(current, { title: "Renew cert", due: new Date(DUE).toISOString(), completed: false })
    ).toEqual({});
  });

  it("renames, and sends several changes together", () => {
    expect(todoChanges(current, { title: "Renew TLS cert", due: null, completed: true }, NOW)).toEqual({
      title: "Renew TLS cert",
      todo_due: 0,
      todo_completed: NOW,
    });
  });
});

describe("findTodoDuplicate when renaming", () => {
  it("doesn't count the to-do being renamed as its own duplicate", () => {
    expect(findTodoDuplicate([current], "RENEW cert", "1")).toBeUndefined();
    expect(findTodoDuplicate([current], "Renew cert", "2")?.id).toBe("1");
  });
});

describe("describeChanges", () => {
  const before: Todo = {
    id: "1",
    title: "Renew cert",
    notebookId: "ops",
    notebookPath: "Ops",
    due: "2026-12-10T09:00:00+01:00",
    completed: false,
    overdue: false,
    updatedTime: "2026-12-01T00:00:00.000Z",
  };

  it("says what changed, with the old values", () => {
    const after = { ...before, title: "Renew TLS cert", due: null, completed: true };

    expect(describeChanges(before, after)).toEqual([
      'renamed from "Renew cert"',
      "due moved from 2026-12-10T09:00:00+01:00 to none",
      "ticked off as done",
    ]);
  });

  it("says reopened, and nothing when nothing changed", () => {
    expect(describeChanges({ ...before, completed: true }, before)).toEqual(["reopened"]);
    expect(describeChanges(before, before)).toEqual([]);
  });
});
