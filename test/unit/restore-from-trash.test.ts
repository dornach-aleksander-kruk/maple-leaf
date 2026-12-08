import { describe, expect, it } from "vitest";
import type { Folder } from "../../src/interfaces/folder.js";
import type { JoplinNote } from "../../src/interfaces/joplin-note.js";
import { restoreFromTrashInputSchema } from "../../src/schemas/restore-from-trash-input.js";
import { formatRestored } from "../../src/tools/restore-from-trash.js";
import { planRestore } from "../../src/trash.js";

const T = Date.UTC(2026, 11, 5, 12);

const folder = (id: string, parent_id = "", deleted_time = 0): Folder => ({
  id,
  title: id,
  parent_id,
  deleted_time,
});
const note = (id: string, parent_id: string, deleted_time = 0): JoplinNote => ({
  id,
  title: id,
  parent_id,
  updated_time: 0,
  deleted_time,
});

const folders = [folder("Work"), folder("Old", "Work", T), folder("Sub", "Old", T)];
const notes = [note("a", "Old", T), note("b", "Sub", T), note("loose", "Work", T), note("live", "Work")];

describe("planRestore", () => {
  it("restores a note deleted on its own by itself", () => {
    expect(planRestore(folders, notes, "loose")).toMatchObject({ folderIds: [], noteIds: ["loose"] });
  });

  it("restores everything under a notebook, the notebook itself last", () => {
    expect(planRestore(folders, notes, "Old")).toMatchObject({
      folderIds: ["Sub", "Old"],
      noteIds: ["a", "b"],
    });
  });

  it.each(["a", "b", "Sub"])("points %s to the top deleted notebook", (id) => {
    expect(() => planRestore(folders, notes, id)).toThrow(/Restore that notebook \(id: Old\)/);
  });

  it("refuses something that isn't in the trash", () => {
    expect(() => planRestore(folders, notes, "live")).toThrow(/isn't in the trash/);
    expect(() => planRestore(folders, notes, "Work")).toThrow(/isn't in the trash/);
  });

  it("refuses an unknown id", () => {
    expect(() => planRestore(folders, notes, "nope")).toThrow(/Call list_trash/);
  });
});

describe("formatRestored", () => {
  const base = { id: "1", title: "Old", path: "Work / Old", deletedTime: "2026-12-05T13:00:00+01:00" };

  it("says where a note went back to", () => {
    expect(formatRestored({ ...base, type: "note", title: "Topics" })).toBe(
      'Restored note "Topics" to "Work / Old".'
    );
  });

  it("says what came back with a notebook", () => {
    expect(formatRestored({ ...base, type: "notebook", notebookCount: 1, noteCount: 2 })).toBe(
      'Restored notebook "Work / Old" with 1 sub-notebook and 2 notes.'
    );
  });
});

describe("restoreFromTrashInputSchema", () => {
  it("needs a non-empty id", () => {
    expect(restoreFromTrashInputSchema.safeParse({ itemId: "  " }).success).toBe(false);
    expect(restoreFromTrashInputSchema.safeParse({}).success).toBe(false);
  });
});
