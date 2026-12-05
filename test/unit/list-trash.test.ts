import { describe, expect, it } from "vitest";
import type { Folder } from "../../src/interfaces/folder.js";
import type { JoplinNote } from "../../src/interfaces/joplin-note.js";
import { listTrashInputSchema } from "../../src/schemas/list-trash-input.js";
import type { TrashItem } from "../../src/schemas/trash-item.js";
import { toTrashItems } from "../../src/trash.js";
import { formatTrash } from "../../src/tools/list-trash.js";

const T = Date.UTC(2026, 11, 5, 12);

const folder = (id: string, parent_id = "", deleted_time = 0): Folder => ({
  id,
  title: id,
  parent_id,
  deleted_time,
});
const note = (id: string, parent_id: string, deleted_time = 0, is_todo = 0): JoplinNote => ({
  id,
  title: id,
  parent_id,
  updated_time: 0,
  deleted_time,
  is_todo,
});

describe("toTrashItems", () => {
  it("lists a trashed notebook once, counting what went with it", () => {
    const folders = [folder("Work"), folder("Old", "Work", T), folder("Sub", "Old", T)];
    const notes = [note("a", "Old", T), note("b", "Sub", T), note("live", "Work")];

    expect(toTrashItems(folders, notes)).toEqual([
      {
        type: "notebook",
        id: "Old",
        title: "Old",
        path: "Work / Old",
        deletedTime: expect.any(String),
        notebookCount: 1,
        noteCount: 2,
      },
    ]);
  });

  it("lists notes and to-dos deleted on their own, with the notebook they were in", () => {
    const folders = [folder("Backend"), folder("Kafka", "Backend")];
    const notes = [note("Topics", "Kafka", T), note("Renew", "Backend", T, 1), note("live", "Kafka")];

    expect(toTrashItems(folders, notes).map(({ type, title, path }) => ({ type, title, path }))).toEqual([
      { type: "note", title: "Topics", path: "Backend / Kafka" },
      { type: "todo", title: "Renew", path: "Backend" },
    ]);
  });

  it("gives a sub-notebook its own entry when its parent is still in place", () => {
    const items = toTrashItems([folder("Work"), folder("Ops", "Work", T)], []);

    expect(items).toMatchObject([{ type: "notebook", path: "Work / Ops", notebookCount: 0, noteCount: 0 }]);
  });

  it("puts the most recently deleted first, and says when", () => {
    const items = toTrashItems([folder("A")], [note("older", "A", T - 1000), note("newer", "A", T)]);

    expect(items.map((i) => i.title)).toEqual(["newer", "older"]);
    expect(new Date(items[0].deletedTime).getTime()).toBe(T);
  });

  it("keeps the order for things deleted within the same second", () => {
    const items = toTrashItems(
      [folder("A"), folder("Old", "", T + 100)],
      [note("later", "A", T + 900), note("earlier", "A", T + 50)]
    );

    expect(items.map((i) => i.title)).toEqual(["later", "Old", "earlier"]);
  });

  it("is empty when nothing is trashed", () => {
    expect(toTrashItems([folder("A")], [note("n", "A")])).toEqual([]);
  });
});

describe("formatTrash", () => {
  const notebook: TrashItem = {
    type: "notebook",
    id: "1",
    title: "Old",
    path: "Work / Old",
    deletedTime: "2026-12-05T13:00:00+01:00",
    notebookCount: 1,
    noteCount: 3,
  };
  const loose: TrashItem = {
    type: "note",
    id: "2",
    title: "Topics",
    path: "Kafka",
    deletedTime: "2026-12-04T10:00:00+01:00",
  };

  it("says what each item was, where it was and when it went", () => {
    expect(formatTrash([notebook, loose], false)).toBe(
      "2 items in the trash, newest first:\n" +
        '- notebook "Old" (id: 1) was at "Work / Old", deleted 2026-12-05T13:00:00+01:00, with 1 sub-notebook and 3 notes\n' +
        '- note "Topics" (id: 2) was in "Kafka", deleted 2026-12-04T10:00:00+01:00\n' +
        "They can be restored from the trash in Joplin."
    );
  });

  it("leaves out sub-notebooks when there are none, and says when there are more", () => {
    const text = formatTrash([{ ...notebook, notebookCount: 0, noteCount: 1 }], true);

    expect(text).toMatch(/, with 1 note\n/);
    expect(text).toMatch(/There are more/);
  });

  it("says when the trash is empty", () => {
    expect(formatTrash([], false)).toBe("The trash is empty.");
  });
});

describe("listTrashInputSchema", () => {
  it("defaults the limit and keeps it within 1-100", () => {
    expect(listTrashInputSchema.parse({})).toEqual({ limit: 50 });
    expect(listTrashInputSchema.safeParse({ limit: 0 }).success).toBe(false);
    expect(listTrashInputSchema.safeParse({ limit: 101 }).success).toBe(false);
  });
});
