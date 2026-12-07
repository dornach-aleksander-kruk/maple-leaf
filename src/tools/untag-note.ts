import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { JoplinClient } from "../joplin-client.js";
import { untagNoteInputSchema } from "../schemas/untag-note-input.js";
import { untagNoteResultSchema, type UntagNoteResult } from "../schemas/untag-note-result.js";
import { planUntagging } from "../tags.js";
import { errorResult } from "../tool-result.js";

const quoted = (names: string[]) => names.map((n) => `"${n}"`).join(", ");

/** What the model reads back, e.g. `Removed "draft" from note "Topics".` */
export function untagSummary(r: UntagNoteResult): string {
  const lines: string[] = [];
  if (r.removed.length > 0) lines.push(`Removed ${quoted(r.removed)} from note "${r.noteTitle}".`);
  if (r.notOnNote.length > 0) {
    lines.push(`Note "${r.noteTitle}" didn't have ${quoted(r.notOnNote)}.`);
  }
  lines.push(`Its tags now: ${r.tags.length > 0 ? quoted(r.tags) : "none"}.`);
  return lines.join("\n");
}

export function registerUntagNote(server: McpServer, joplin: JoplinClient) {
  server.registerTool(
    "untag_note",
    {
      title: "Untag Note",
      description:
        "Take one or more tags off a note or to-do, e.g. when the user says a note is no " +
        "longer a draft or was tagged by mistake. Only the link between the note and the " +
        "tag goes: the note's content stays, and the tag itself stays too (other notes may " +
        "use it; list_tags shows it with 0 notes when none do). Get the note id from " +
        "search_notes or list_todos. Tell the user which tags were removed.",
      inputSchema: untagNoteInputSchema,
      outputSchema: untagNoteResultSchema,
      annotations: {
        readOnlyHint: false,
        // Nothing is lost: tag_note puts the tag back. That's also why this
        // doesn't ask the user to confirm, unlike the delete tools.
        destructiveHint: false,
        idempotentHint: true, // removing a tag that's already gone changes nothing
        openWorldHint: false,
      },
    },
    async ({ noteId, tags }) => {
      try {
        const note = await joplin.getNote(noteId);
        if (!note) {
          return errorResult(`No note with id ${noteId}. Call search_notes to get valid ids.`);
        }

        const plan = planUntagging(tags, await joplin.listNoteTags(noteId));
        for (const tag of plan.remove) await joplin.removeTagFromNote(tag.id, noteId);

        const result: UntagNoteResult = {
          noteId,
          noteTitle: note.title,
          removed: plan.remove.map((t) => t.title),
          notOnNote: plan.notOnNote,
          // Read back from Joplin, so the answer shows what it really stored.
          tags: (await joplin.listNoteTags(noteId))
            .map((t) => t.title)
            .sort((a, b) => a.localeCompare(b)),
        };
        return {
          content: [{ type: "text", text: untagSummary(result) }],
          structuredContent: result,
        };
      } catch (error) {
        return errorResult((error as Error).message);
      }
    }
  );
}
