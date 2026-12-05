import { UNKNOWN_NOTEBOOK } from "./constants.js";
import type { JoplinNote } from "./interfaces/joplin-note.js";
import type { TodoFilter } from "./interfaces/todo-filter.js";
import type { Notebook } from "./schemas/notebook.js";
import type { Todo } from "./schemas/todo.js";
import { sameTitle } from "./titles.js";

/**
 * A time as ISO 8601 with the local offset, e.g. "2026-12-10T09:00:00+01:00".
 * toISOString() would give UTC ("08:00:00Z"), and a model reading that back
 * could tell the user the wrong hour.
 */
export function toLocalIso(ms: number): string {
  const date = new Date(ms);
  const pad = (n: number) => String(Math.abs(n)).padStart(2, "0");
  // getTimezoneOffset is minutes *behind* UTC, so +01:00 comes back as -60.
  const offset = -date.getTimezoneOffset();
  const sign = offset >= 0 ? "+" : "-";
  return (
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}` +
    `T${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}` +
    `${sign}${pad(Math.trunc(offset / 60))}:${pad(offset % 60)}`
  );
}

/**
 * The due time in milliseconds for Joplin, from what the model sent.
 * A time without an offset is read as local time; JavaScript's Date already
 * does that for "2026-12-10T09:00", which is what we want.
 */
export const toDueTime = (due: string): number => new Date(due).getTime();

/**
 * A Joplin to-do as the tools return it, with its notebook's full path.
 * `now` is a parameter so tests can pin the clock for `overdue`.
 */
export function toTodo(note: JoplinNote, notebooks: Notebook[], now = Date.now()): Todo {
  const notebook = notebooks.find((n) => n.id === note.parent_id);
  return {
    id: note.id,
    title: note.title,
    notebookId: note.parent_id,
    notebookPath: notebook?.path ?? UNKNOWN_NOTEBOOK,
    due: note.todo_due ? toLocalIso(note.todo_due) : null,
    completed: Boolean(note.todo_completed),
    overdue: !note.todo_completed && Boolean(note.todo_due) && note.todo_due! < now,
    updatedTime: new Date(note.updated_time).toISOString(),
  };
}

/**
 * What a new to-do with this title would duplicate: a note or an open to-do
 * with the same title. A to-do that's already done doesn't count, so
 * recurring tasks ("Pay rent") can be added again once the last one is ticked off.
 */
export function findTodoDuplicate(notes: JoplinNote[], title: string): JoplinNote | undefined {
  return notes.find((n) => sameTitle(n.title, title) && !(n.is_todo && n.todo_completed));
}

/**
 * The to-dos that pass the filter. With dueBefore, to-dos without a due date
 * are left out: "what's due this week" shouldn't list tasks with no date.
 */
export function filterTodos(todos: JoplinNote[], filter: TodoFilter): JoplinNote[] {
  return todos.filter((t) => {
    const done = Boolean(t.todo_completed);
    if (filter.status === "open" && done) return false;
    if (filter.status === "done" && !done) return false;
    if (filter.notebookIds && !filter.notebookIds.has(t.parent_id)) return false;
    if (filter.dueBefore !== undefined && !(t.todo_due && t.todo_due < filter.dueBefore)) {
      return false;
    }
    return true;
  });
}

/**
 * Soonest due first, so overdue and urgent tasks are on top; to-dos without
 * a due date go last. Ties (and the no-date group) by title, so the order
 * doesn't jump around between calls.
 */
export function byDue(a: JoplinNote, b: JoplinNote): number {
  const dueA = a.todo_due || Infinity;
  const dueB = b.todo_due || Infinity;
  if (dueA !== dueB) return dueA < dueB ? -1 : 1;
  return a.title.localeCompare(b.title);
}
