import { z } from "zod";
import { trashItemSchema } from "./trash-item.js";

// What restore_from_trash returns: the item as it was listed in the trash.
export const restoreFromTrashResultSchema = z.object({ item: trashItemSchema });

export type RestoreFromTrashResult = z.infer<typeof restoreFromTrashResultSchema>;
