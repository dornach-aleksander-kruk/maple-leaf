import { describe, expect, it } from "vitest";
import type { JoplinNote } from "../../src/interfaces/joplin-note.js";
import { listTodosInputSchema } from "../../src/schemas/list-todos-input.js";
import type { Todo } from "../../src/schemas/todo.js";
import { byDue, filterTodos, toTodo } from "../../src/todos.js";
import { formatTodos } from "../../src/tools/list-todos.js";

const DAY = 24 * 60 * 60 * 1000;
const NOW = Date.UTC(2026, 11, 5, 12);

const todo = (id: string, extra: Partial<JoplinNote> = {}): JoplinNote => ({
  id,
  title: id,
  parent_id: "work",
  updated_time: 0,
  is_todo: 1,
  todo_due: 0,
  todo_completed: 0,
  ...extra,
});

describe("listTodosInputSchema", () => {
  it("lists open to-dos everywhere when given nothing", () => {
    expect(listTodosInputSchema.parse({})).toEqual({ status: "open", limit: 50 });
  });

  it("rejects an unknown status or a dueBefore without a time", () => {
    expect(listTodosInputSchema.safeParse({ status: "pending" }).success).toBe(false);
    expect(listTodosInputSchema.safeParse({ dueBefore: "2026-12-14" }).success).toBe(false);
  });
});

describe("filterTodos", () => {
  const todos = [
    todo("open", { todo_due: NOW + DAY }),
    todo("done", { todo_completed: NOW - DAY }),
    todo("home", { parent_id: "home" }),
    todo("later", { todo_due: NOW + 30 * DAY }),
  ];
  const ids = (list: JoplinNote[]) => list.map((t) => t.id);

  it("keeps open, done or all to-dos", () => {
    expect(ids(filterTodos(todos, { status: "open" }))).toEqual(["open", "home", "later"]);
    expect(ids(filterTodos(todos, { status: "done" }))).toEqual(["done"]);
    expect(filterTodos(todos, { status: "all" })).toHaveLength(4);
  });

  it("keeps only the given notebooks", () => {
    expect(ids(filterTodos(todos, { status: "all", notebookIds: new Set(["home"]) }))).toEqual([
      "home",
    ]);
  });

  it("keeps only to-dos due before the time, leaving out ones without a due date", () => {
    const dueSoon = filterTodos(todos, { status: "open", dueBefore: NOW + 7 * DAY });
    expect(ids(dueSoon)).toEqual(["open"]);
  });
});

describe("byDue", () => {
  it("puts the soonest due first and to-dos without a due date last, ties by title", () => {
    const sorted = [
      todo("no date B"),
      todo("next week", { todo_due: NOW + 7 * DAY }),
      todo("no date A"),
      todo("overdue", { todo_due: NOW - DAY }),
      todo("tomorrow", { todo_due: NOW + DAY }),
    ].sort(byDue);

    expect(sorted.map((t) => t.id)).toEqual([
      "overdue",
      "tomorrow",
      "next week",
      "no date A",
      "no date B",
    ]);
  });
});

describe("toTodo overdue", () => {
  const notebooks = [{ id: "work", title: "Work", parentId: null, path: "Work" }];
  const overdue = (extra: Partial<JoplinNote>) => toTodo(todo("t", extra), notebooks, NOW).overdue;

  it("is overdue only when open and the due time has passed", () => {
    expect(overdue({ todo_due: NOW - 1 })).toBe(true);
    expect(overdue({ todo_due: NOW + 1 })).toBe(false);
    expect(overdue({ todo_due: 0 })).toBe(false);
    expect(overdue({ todo_due: NOW - 1, todo_completed: NOW })).toBe(false);
  });
});

describe("formatTodos", () => {
  const base: Todo = {
    id: "1",
    title: "Renew cert",
    notebookId: "ops",
    notebookPath: "Work / Ops",
    due: "2026-12-04T09:00:00+01:00",
    completed: false,
    overdue: true,
    updatedTime: "2026-12-01T00:00:00.000Z",
  };
  const now = "2026-12-05T13:00:00+01:00";

  it("starts with the current time and shows checkboxes, notebooks and due times", () => {
    const done: Todo = { ...base, id: "2", title: "Pay rent", due: null, completed: true, overdue: false };

    expect(formatTodos([base, done], false, now)).toBe(
      "Now: 2026-12-05T13:00:00+01:00.\n" +
        "2 to-dos:\n" +
        "- [ ] Renew cert (id: 1) in Work / Ops, due 2026-12-04T09:00:00+01:00 (OVERDUE)\n" +
        "- [x] Pay rent (id: 2) in Work / Ops"
    );
  });

  it("says when there's nothing, and when there are more than shown", () => {
    expect(formatTodos([], false, now)).toBe(`Now: ${now}.\nNo to-dos found.`);
    expect(formatTodos([base], true, now)).toMatch(/There are more\. .*raise the limit\.$/);
  });
});
