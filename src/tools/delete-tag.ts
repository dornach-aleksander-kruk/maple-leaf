import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { canConfirm, confirm } from "../confirm.js";
import type { JoplinTag } from "../interfaces/joplin-tag.js";
import type { JoplinClient } from "../joplin-client.js";
import { deleteTagInputSchema } from "../schemas/delete-tag-input.js";
import { deleteTagResultSchema, type DeleteTagResult } from "../schemas/delete-tag-result.js";
import { findTag } from "../tags.js";
import { errorResult, plural } from "../tool-result.js";

// Joplin has no trash for tags, so a deleted tag is gone for good, the only
// exception to "delete to the trash" in Maple Leaf. To keep that safe, this
// tool only deletes tags no note has: all that's lost is the name, which
// tag_note can create again. A tag that's still in use has to be taken off
// its notes first (untag_note), so nothing is untagged as a side effect.

/** Why a tag that's still in use can't be deleted, and what to do instead. */
export function inUseMessage(title: string, notes: number): string {
  return (
    `Tag "${title}" is on ${plural(notes, "note")}, so Maple Leaf won't delete it: Joplin ` +
    "has no trash for tags, and those notes would lose it for good. Take it off them " +
    `with untag_note first (search_notes with "tag:${title}" finds them), or delete ` +
    "it in the Joplin app."
  );
}

/**
 * The question shown to the user. It says plainly that there's no undo, and
 * warns about notes in the trash: Joplin doesn't list them under a tag, so
 * we can't tell whether any has it, but they keep their tags and would come
 * back without this one if restored.
 */
export function deleteTagQuestion(tag: JoplinTag): string {
  return (
    `Delete tag "${tag.title}" for good? No note uses it (notes in the trash that have ` +
    "it would come back without it). Joplin has no trash for tags, so it can't be " +
    "restored, only created again."
  );
}

export function registerDeleteTag(server: McpServer, joplin: JoplinClient) {
  server.registerTool(
    "delete_tag",
    {
      title: "Delete Tag",
      description:
        "Delete a tag that no note uses any more, e.g. to clean up a typo (\"kafak\") or " +
        "old tags list_tags shows with 0 notes. It refuses tags that are still on notes: " +
        "take those off with untag_note first, and only if the user wants that. Joplin " +
        "has no trash for tags, so this is permanent. This tool always asks the user to " +
        "confirm in a prompt of its own, so you can't skip the confirmation. If the user " +
        "says no, nothing is deleted: tell them so and don't retry.",
      inputSchema: deleteTagInputSchema,
      outputSchema: deleteTagResultSchema,
      annotations: {
        readOnlyHint: false,
        destructiveHint: true,
        idempotentHint: false,
        openWorldHint: false,
      },
    },
    async ({ tag: name }) => {
      try {
        // Without a way to ask the user, never delete.
        if (!canConfirm(server)) {
          return errorResult(
            "This app can't show confirmation prompts (MCP elicitation), so Maple Leaf " +
              "won't delete tags here. The user can delete it in Joplin instead."
          );
        }

        const found = findTag(name, await joplin.listTags());
        if (!found) {
          return errorResult(`No tag called "${name}". Call list_tags to see the tags there are.`);
        }
        const tag = { id: found.id, title: found.title };

        // Checked before asking, so the user is never asked about a tag in use.
        const before = await joplin.countTaggedNotes(tag.id);
        if (before > 0) return errorResult(inUseMessage(tag.title, before));

        const yes = await confirm(server, deleteTagQuestion(tag), "Yes, delete it");
        if (!yes) {
          const result: DeleteTagResult = { deleted: false, tag };
          return {
            content: [
              { type: "text", text: `The user didn't confirm, so tag "${tag.title}" was not deleted.` },
            ],
            structuredContent: result,
          };
        }

        // The prompt can stay open for minutes; the tag may have been put on
        // a note in the meantime. Check again right before deleting.
        const now = await joplin.countTaggedNotes(tag.id);
        if (now > 0) return errorResult(inUseMessage(tag.title, now));

        await joplin.deleteTag(tag.id);

        const result: DeleteTagResult = { deleted: true, tag };
        return {
          content: [
            {
              type: "text",
              text: `Deleted tag "${tag.title}" for good. tag_note can create it again if needed.`,
            },
          ],
          structuredContent: result,
        };
      } catch (error) {
        return errorResult((error as Error).message);
      }
    }
  );
}
