import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { JoplinClient } from "../joplin-client.js";
import { tagNoteInputSchema } from "../schemas/tag-note-input.js";
import { tagNoteResultSchema, type TagNoteResult } from "../schemas/tag-note-result.js";
import { planTagging } from "../tags.js";
import { errorResult } from "../tool-result.js";

const quoted = (names: string[]) => names.map((n) => `"${n}"`).join(", ");

/** What the model reads back, e.g. `Tagged note "Topics" with "kafka" (new tag).` */
export function tagSummary(r: TagNoteResult): string {
  const lines: string[] = [];
  if (r.added.length > 0) {
    const fresh =
      r.created.length > 0
        ? ` (new ${r.created.length === 1 ? "tag" : "tags"}: ${quoted(r.created)})`
        : "";
    lines.push(`Tagged note "${r.noteTitle}" with ${quoted(r.added)}${fresh}.`);
  }
  if (r.alreadyThere.length > 0) {
    lines.push(`Note "${r.noteTitle}" already had ${quoted(r.alreadyThere)}.`);
  }
  lines.push(`Its tags now: ${r.tags.length > 0 ? quoted(r.tags) : "none"}.`);
  return lines.join("\n");
}

export function registerTagNote(server: McpServer, joplin: JoplinClient) {
  server.registerTool(
    "tag_note",
    {
      title: "Tag Note",
      description:
        "Put one or more tags on a note or to-do, e.g. when the user asks to tag it, or " +
        "right after saving a note when they keep their notes tagged. Call list_tags " +
        "first and reuse an existing tag where one fits (\"kubernetes\" rather than a new " +
        "\"k8s\"); a tag that doesn't exist yet is created. Get the note id from " +
        "search_notes, list_todos or create_note. Tell the user which tags were added and " +
        "which ones are new.",
      inputSchema: tagNoteInputSchema,
      outputSchema: tagNoteResultSchema,
      annotations: {
        readOnlyHint: false,
        destructiveHint: false, // untag_note takes a tag off again
        idempotentHint: true, // tagging with the same tag twice changes nothing
        openWorldHint: false,
      },
    },
    async ({ noteId, tags }) => {
      try {
        const note = await joplin.getNote(noteId);
        if (!note) {
          return errorResult(`No note with id ${noteId}. Call search_notes to get valid ids.`);
        }
        const [allTags, noteTags] = await Promise.all([joplin.listTags(), joplin.listNoteTags(noteId)]);

        const plan = planTagging(tags, allTags, noteTags);
        // One at a time: a new tag must exist before it can go on the note.
        const created = [];
        for (const name of plan.create) created.push(await joplin.createTag(name));
        const toAdd = [...plan.attach, ...created];
        for (const tag of toAdd) await joplin.addTagToNote(tag.id, noteId);

        const result: TagNoteResult = {
          noteId,
          noteTitle: note.title,
          added: toAdd.map((t) => t.title),
          created: created.map((t) => t.title),
          alreadyThere: plan.alreadyThere,
          // Read back from Joplin, so the answer shows what it really stored.
          tags: (await joplin.listNoteTags(noteId))
            .map((t) => t.title)
            .sort((a, b) => a.localeCompare(b)),
        };
        return {
          content: [{ type: "text", text: tagSummary(result) }],
          structuredContent: result,
        };
      } catch (error) {
        return errorResult((error as Error).message);
      }
    }
  );
}
