import { UNKNOWN_NOTEBOOK } from "./constants.js";
import type { Folder } from "./interfaces/folder.js";
import type { JoplinNote } from "./interfaces/joplin-note.js";
import { descendantIds, toNotebooks } from "./notebook-tree.js";
import type { TrashItem } from "./schemas/trash-item.js";
import { toLocalIso } from "./time.js";

/**
 * What's in the trash, the way the user put it there, newest first.
 *
 * When a notebook goes to the trash, Joplin trashes its sub-notebooks and
 * notes with it. Listing all of those one by one would bury the one thing
 * the user actually deleted, so they're counted under that notebook. A
 * note (or sub-notebook) only gets its own entry when its parent is still
 * in place, i.e. when it was deleted on its own.
 */
export function toTrashItems(folders: Folder[], notes: JoplinNote[]): TrashItem[] {
  // Paths come from every notebook, trashed or not, so each item can say
  // where it was.
  const paths = new Map(toNotebooks(folders).map((n) => [n.id, n.path]));
  const trashed = new Set(folders.filter((f) => f.deleted_time).map((f) => f.id));
  // Sorted by Joplin's milliseconds, kept next to each item: the ISO string
  // shown to the model only has whole seconds, so things deleted in the same
  // second would come out in a random order.
  const items: Array<{ ms: number; item: TrashItem }> = [];

  for (const folder of folders) {
    if (!folder.deleted_time || trashed.has(folder.parent_id)) continue;
    const inside = new Set([folder.id, ...descendantIds(folders, folder.id)]);
    items.push({
      ms: folder.deleted_time,
      item: {
        type: "notebook",
        id: folder.id,
        title: folder.title,
        path: paths.get(folder.id) ?? folder.title,
        deletedTime: toLocalIso(folder.deleted_time),
        notebookCount: inside.size - 1,
        noteCount: notes.filter((n) => n.deleted_time && inside.has(n.parent_id)).length,
      },
    });
  }

  for (const note of notes) {
    if (!note.deleted_time || trashed.has(note.parent_id)) continue;
    items.push({
      ms: note.deleted_time,
      item: {
        type: note.is_todo ? "todo" : "note",
        id: note.id,
        title: note.title,
        path: paths.get(note.parent_id) ?? UNKNOWN_NOTEBOOK,
        deletedTime: toLocalIso(note.deleted_time),
      },
    });
  }

  return items.sort((a, b) => b.ms - a.ms).map(({ item }) => item);
}
