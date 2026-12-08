import type { TrashItem } from "../schemas/trash-item.js";

/** What has to be taken out of the trash to bring one item back. */
export interface RestorePlan {
  item: TrashItem;
  /** Notebooks to restore, the item itself last (when it is a notebook). */
  folderIds: string[];
  /** Notes and to-dos to restore. */
  noteIds: string[];
}
