import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { JoplinClient } from "../joplin-client.js";
import { listTrashInputSchema } from "../schemas/list-trash-input.js";
import { trashItemSchema, type TrashItem } from "../schemas/trash-item.js";
import { errorResult, plural } from "../tool-result.js";
import { toTrashItems } from "../trash.js";

/** One line per item: what it is, where it was and when it went. */
function formatItem(item: TrashItem): string {
  const head = `- ${item.type} "${item.title}" (id: ${item.id})`;
  if (item.type === "notebook") {
    const contents = [
      ...(item.notebookCount ? [plural(item.notebookCount, "sub-notebook")] : []),
      plural(item.noteCount ?? 0, "note"),
    ].join(" and ");
    return `${head} was at "${item.path}", deleted ${item.deletedTime}, with ${contents}`;
  }
  return `${head} was in "${item.path}", deleted ${item.deletedTime}`;
}

/** Plain-text list for the model, newest first. */
export function formatTrash(items: TrashItem[], hasMore: boolean): string {
  if (items.length === 0) return "The trash is empty.";
  const more = hasMore ? "\nThere are more; raise the limit to see older ones." : "";
  return (
    `${plural(items.length, "item")} in the trash, newest first:\n` +
    `${items.map(formatItem).join("\n")}${more}\n` +
    "They can be restored from the trash in Joplin."
  );
}

export function registerListTrash(server: McpServer, joplin: JoplinClient) {
  server.registerTool(
    "list_trash",
    {
      title: "List Trash",
      description:
        "Show what's in Joplin's trash, newest first: deleted notebooks (with how many " +
        "notes went with them), notes and to-dos, each with where it was and when it was " +
        "deleted. Call this when the user asks what they deleted, whether something is in " +
        "the trash, or wants to find a note that's gone missing (search_notes and " +
        "list_todos don't look in the trash). Notes inside a deleted notebook are counted " +
        "under it, not listed one by one. Things in the trash can be restored in Joplin.",
      inputSchema: listTrashInputSchema,
      outputSchema: { items: z.array(trashItemSchema), hasMore: z.boolean() },
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async ({ limit }) => {
      try {
        const { folders, notes } = await joplin.listWithTrash();
        const all = toTrashItems(folders, notes);
        const items = all.slice(0, limit);
        const hasMore = all.length > limit;
        return {
          content: [{ type: "text", text: formatTrash(items, hasMore) }],
          structuredContent: { items, hasMore },
        };
      } catch (error) {
        return errorResult((error as Error).message);
      }
    }
  );
}
