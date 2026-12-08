import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { JoplinClient } from "../joplin-client.js";
import { restoreFromTrashInputSchema } from "../schemas/restore-from-trash-input.js";
import {
  restoreFromTrashResultSchema,
  type RestoreFromTrashResult,
} from "../schemas/restore-from-trash-result.js";
import type { TrashItem } from "../schemas/trash-item.js";
import { errorResult, plural } from "../tool-result.js";
import { planRestore } from "../trash.js";

/** Says what came back and where the user will find it. */
export function formatRestored(item: TrashItem): string {
  if (item.type !== "notebook") {
    return `Restored ${item.type} "${item.title}" to "${item.path}".`;
  }
  const contents = [
    ...(item.notebookCount ? [plural(item.notebookCount, "sub-notebook")] : []),
    plural(item.noteCount ?? 0, "note"),
  ].join(" and ");
  return `Restored notebook "${item.path}" with ${contents}.`;
}

export function registerRestoreFromTrash(server: McpServer, joplin: JoplinClient) {
  server.registerTool(
    "restore_from_trash",
    {
      title: "Restore From Trash",
      description:
        "Bring a deleted notebook, note or to-do back from Joplin's trash to where it was. " +
        "Call this when the user wants something they deleted back, or to undo a delete. " +
        "Get the id from list_trash. A notebook comes back with everything of it that's in " +
        "the trash. A note inside a deleted notebook can't be restored on its own.",
      inputSchema: restoreFromTrashInputSchema,
      outputSchema: restoreFromTrashResultSchema,
      // No confirmation: nothing is lost, and the item can be deleted again.
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: false,
        openWorldHint: false,
      },
    },
    async ({ itemId }) => {
      try {
        const { folders, notes } = await joplin.listWithTrash();
        const { item, folderIds, noteIds } = planRestore(folders, notes, itemId);

        // One at a time, and notes first, so the order in the plan holds.
        for (const id of noteIds) await joplin.restoreNote(id);
        for (const id of folderIds) await joplin.restoreFolder(id);

        const result: RestoreFromTrashResult = { item };
        return {
          content: [{ type: "text", text: formatRestored(item) }],
          structuredContent: result,
        };
      } catch (error) {
        return errorResult((error as Error).message);
      }
    }
  );
}
