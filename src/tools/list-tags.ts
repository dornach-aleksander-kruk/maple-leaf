import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { JoplinClient } from "../joplin-client.js";
import { tagSchema, type Tag } from "../schemas/tag.js";
import { toTags } from "../tags.js";
import { errorResult, plural } from "../tool-result.js";

/** Plain-text list for the model, one tag per line, A-Z. */
export function formatTags(tags: Tag[]): string {
  if (tags.length === 0) return "No tags yet.";
  const lines = tags.map((t) => `- ${t.title} (id: ${t.id}): ${plural(t.noteCount, "note")}`);
  return (
    `${plural(tags.length, "tag")}, A-Z:\n${lines.join("\n")}\n` +
    'To find the notes with a tag, call search_notes with "tag:<name>".'
  );
}

export function registerListTags(server: McpServer, joplin: JoplinClient) {
  server.registerTool(
    "list_tags",
    {
      title: "List Tags",
      description:
        "List all tags in Joplin, A-Z, with how many notes each has. Call this when the " +
        "user asks what tags they have or which topics they tag most, before tagging a " +
        "note (to reuse an existing tag instead of making a near duplicate, e.g. 'k8s' " +
        "next to 'kubernetes'), or to check a tag's exact name before searching with " +
        '"tag:<name>" in search_notes. Tags with 0 notes are no longer in use.',
      inputSchema: {},
      outputSchema: { tags: z.array(tagSchema) },
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async () => {
      try {
        const joplinTags = await joplin.listTags();
        // The API has no "count per tag" endpoint, so each tag's notes are
        // fetched on their own. In parallel: Joplin is local, and people
        // rarely have more than a few dozen tags.
        const counts = new Map(
          await Promise.all(
            joplinTags.map(async (t) => [t.id, await joplin.countTaggedNotes(t.id)] as const)
          )
        );
        const tags = toTags(joplinTags, counts);
        return {
          content: [{ type: "text", text: formatTags(tags) }],
          structuredContent: { tags },
        };
      } catch (error) {
        return errorResult((error as Error).message);
      }
    }
  );
}
