import type { Folder } from "./interfaces/folder.js";
import type { Notebook } from "./schemas/notebook.js";

/**
 * Turns the flat folder list into notebooks with full paths, in tree order:
 * each parent is followed by its children, siblings sorted alphabetically.
 */
export function toNotebooks(folders: Folder[]): Notebook[] {
  const ids = new Set(folders.map((f) => f.id));
  const children = new Map<string, Folder[]>();
  for (const folder of folders) {
    // A parent we don't know (shouldn't happen) is treated as top level.
    const parent = ids.has(folder.parent_id) ? folder.parent_id : "";
    children.set(parent, [...(children.get(parent) ?? []), folder]);
  }

  const result: Notebook[] = [];
  const visit = (parentId: string, parentPath: string) => {
    const siblings = (children.get(parentId) ?? []).sort((a, b) =>
      a.title.localeCompare(b.title)
    );
    for (const folder of siblings) {
      const path = parentPath ? `${parentPath} / ${folder.title}` : folder.title;
      result.push({ id: folder.id, title: folder.title, path, parentId: parentId || null });
      visit(folder.id, path);
    }
  };
  visit("", "");
  return result;
}

/** Ids of all notebooks inside the given one, at any depth (not including itself). */
export function descendantIds(folders: Folder[], id: string): string[] {
  const result: string[] = [];
  const visit = (parentId: string) => {
    for (const folder of folders) {
      // The checks guard against broken data with cycles.
      if (folder.parent_id === parentId && folder.id !== id && !result.includes(folder.id)) {
        result.push(folder.id);
        visit(folder.id);
      }
    }
  };
  visit(id);
  return result;
}
