import { describe, expect, it } from "vitest";
import type { JoplinNote } from "../../src/interfaces/joplin-note.js";
import { createTodoInputSchema } from "../../src/schemas/create-todo-input.js";
import { toLocalIso } from "../../src/time.js";
import { findTodoDuplicate, toDueTime, toTodo } from "../../src/todos.js";

const note = (id: string, title: string, extra: Partial<JoplinNote> = {}): JoplinNote => ({
  id,
  title,
  parent_id: "k",
  updated_time: 0,
  ...extra,
});

describe("createTodoInputSchema", () => {
  it("trims the title, defaults the body and leaves the due date out", () => {
    expect(createTodoInputSchema.parse({ title: " Renew cert ", notebookId: "k" })).toEqual({
      title: "Renew cert",
      body: "",
      notebookId: "k",
    });
  });

  it("accepts a due time in local time, with an offset or in UTC", () => {
    for (const due of ["2026-12-10T09:00", "2026-12-10T09:00:00+01:00", "2026-12-10T08:00:00Z"]) {
      expect(createTodoInputSchema.safeParse({ title: "T", notebookId: "k", due }).success).toBe(
        true
      );
    }
  });

  it("rejects a due date without a time, or one that isn't a date", () => {
    for (const due of ["2026-12-10", "tomorrow", "10.12.2026 09:00"]) {
      expect(createTodoInputSchema.safeParse({ title: "T", notebookId: "k", due }).success).toBe(
        false
      );
    }
  });

  it("rejects a blank title or a missing notebook", () => {
    expect(createTodoInputSchema.safeParse({ title: " ", notebookId: "k" }).success).toBe(false);
    expect(createTodoInputSchema.safeParse({ title: "T" }).success).toBe(false);
  });
});

describe("toDueTime", () => {
  it("reads a time with an offset as that moment", () => {
    expect(toDueTime("2026-12-10T09:00:00+01:00")).toBe(Date.UTC(2026, 11, 10, 8, 0));
  });

  it("reads a time without an offset as local time", () => {
    expect(toDueTime("2026-12-10T09:00")).toBe(new Date(2026, 11, 10, 9, 0).getTime());
  });
});

describe("toLocalIso", () => {
  it("shows the local wall-clock time with the local offset", () => {
    const ms = new Date(2026, 11, 10, 9, 5, 7).getTime();
    expect(toLocalIso(ms)).toMatch(/^2026-12-10T09:05:07[+-]\d{2}:\d{2}$/);
  });

  it("points at the same moment it was given", () => {
    const ms = Date.UTC(2026, 6, 1, 23, 30);
    expect(new Date(toLocalIso(ms)).getTime()).toBe(ms);
  });
});

describe("toTodo", () => {
  const notebooks = [{ id: "k", title: "Kafka", parentId: null, path: "Backend / Kafka" }];

  it("returns the notebook path, the due time and whether it's done", () => {
    const due = Date.UTC(2026, 11, 10, 8);
    const todo = toTodo(note("1", "Renew cert", { is_todo: 1, todo_due: due }), notebooks);

    expect(todo).toMatchObject({
      id: "1",
      title: "Renew cert",
      notebookId: "k",
      notebookPath: "Backend / Kafka",
      completed: false,
    });
    expect(new Date(todo.due!).getTime()).toBe(due);
  });

  it("gives null for no due date and true for a ticked-off to-do", () => {
    const todo = toTodo(note("1", "T", { is_todo: 1, todo_due: 0, todo_completed: 5 }), notebooks);

    expect(todo.due).toBeNull();
    expect(todo.completed).toBe(true);
  });
});

describe("findTodoDuplicate", () => {
  it("finds an open to-do or a note with the same title, ignoring case and spaces", () => {
    const open = [note("1", "Renew cert", { is_todo: 1, todo_completed: 0 })];
    const plain = [note("2", "Renew cert", { is_todo: 0 })];

    expect(findTodoDuplicate(open, " renew CERT ")?.id).toBe("1");
    expect(findTodoDuplicate(plain, "Renew cert")?.id).toBe("2");
  });

  it("ignores a to-do that's already done, so recurring tasks can be added again", () => {
    const done = [note("1", "Pay rent", { is_todo: 1, todo_completed: 1700000000000 })];

    expect(findTodoDuplicate(done, "Pay rent")).toBeUndefined();
  });

  it("finds nothing when no title matches", () => {
    expect(findTodoDuplicate([note("1", "Pay rent")], "Pay bills")).toBeUndefined();
  });
});
