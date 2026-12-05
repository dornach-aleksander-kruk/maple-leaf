import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { canConfirm, confirm } from "../confirm.js";
import type { NoteChanges } from "../interfaces/note-changes.js";
import type { JoplinClient } from "../joplin-client.js";
import { toNotebooks } from "../notebook-tree.js";
import { appendText, findSameTitle, replaceOnce, toNote } from "../notes.js";
import { updateNoteInputSchema } from "../schemas/update-note-input.js";
import { updateNoteResultSchema, type UpdateNoteResult } from "../schemas/update-note-result.js";
import { errorResult, plural } from "../tool-result.js";

/**
 * The question shown before replacing a whole body. It says how much text
 * would be lost, so the user notices when a long note is about to be
 * overwritten with something short.
 */
export function replaceBodyQuestion(title: string, notebookPath: string, oldLength: number): string {
  return (
    `Replace the whole text of note "${title}" in "${notebookPath}"? ` +
    `The current text (${plural(oldLength, "character")}) will be overwritten.`
  );
}

export function registerUpdateNote(server: McpServer, joplin: JoplinClient) {
  server.registerTool(
    "update_note",
    {
      title: "Update Note",
      description:
        "Change a Joplin note (or a to-do's body): rename it, add text at the end " +
        "(append), replace one exact passage (find + replaceWith), or replace the whole " +
        "body (body). Call this when the user wants to add to, fix or rewrite a note. " +
        "Read the note with get_note first, so find matches exactly, and pass its " +
        "updatedTime as expectedUpdatedTime so you don't overwrite changes made since. " +
        "Use one way of changing the body per call, and prefer append or find/replaceWith: " +
        "replacing the whole body asks the user to confirm in a prompt of its own, since the " +
        "old text is lost. If they say no, nothing changes: tell them and don't retry. " +
        "To move a note use move_note; to tick off a to-do use update_todo.",
      inputSchema: updateNoteInputSchema,
      outputSchema: updateNoteResultSchema,
      annotations: {
        readOnlyHint: false,
        destructiveHint: true, // find/replaceWith and body can remove text
        idempotentHint: false, // appending twice adds the text twice
        openWorldHint: false,
      },
    },
    async ({ noteId, title, append, find, replaceWith, body, expectedUpdatedTime }) => {
      try {
        const bodyModes = [append !== undefined, find !== undefined, body !== undefined];
        if (title === undefined && !bodyModes.includes(true)) {
          return errorResult("Nothing to change. Pass title, append, find/replaceWith or body.");
        }
        if (bodyModes.filter(Boolean).length > 1) {
          return errorResult("Use only one of append, find/replaceWith and body per call.");
        }
        if ((find === undefined) !== (replaceWith === undefined)) {
          return errorResult("find and replaceWith go together: pass both or neither.");
        }

        const [current, folders] = await Promise.all([joplin.getNote(noteId), joplin.listFolders()]);
        if (!current) {
          return errorResult(`No note with id ${noteId}. Call search_notes to get valid ids.`);
        }
        const notebooks = toNotebooks(folders);
        const before = toNote(current, notebooks);

        if (expectedUpdatedTime !== undefined && expectedUpdatedTime !== before.updatedTime) {
          return errorResult(
            `The note changed since you read it (now updated ${before.updatedTime}, ` +
              `you expected ${expectedUpdatedTime}). Call get_note again and redo the change.`
          );
        }

        if (title !== undefined) {
          const clash = findSameTitle(await joplin.listNotes(current.parent_id), title, noteId);
          if (clash) {
            return errorResult(
              `A note "${clash.title}" already exists in "${before.notebookPath}" ` +
                `(id: ${clash.id}). Pick a different title.`
            );
          }
        }

        // Work out the new body in memory first, so a bad find fails before
        // anything is saved (e.g. together with a title change).
        const oldBody = current.body ?? "";
        let newBody = oldBody;
        let bodyChange = "";
        if (append !== undefined) {
          newBody = appendText(oldBody, append);
          bodyChange = `appended ${plural(append.length, "character")}`;
        } else if (find !== undefined) {
          const edit = replaceOnce(oldBody, find, replaceWith!);
          if ("error" in edit) return errorResult(edit.error);
          newBody = edit.body;
          bodyChange = "replaced one passage";
        } else if (body !== undefined) {
          newBody = body;
          bodyChange = "replaced the whole body";
        }

        const changes: NoteChanges = {};
        if (title !== undefined && title !== current.title) changes.title = title;
        if (newBody !== oldBody) changes.body = newBody;

        if (Object.keys(changes).length === 0) {
          const result: UpdateNoteResult = { updated: false, note: before };
          return {
            content: [
              {
                type: "text",
                text: `Note "${before.title}" (id: ${noteId}): nothing changed, it was already like that.`,
              },
            ],
            structuredContent: result,
          };
        }

        // Replacing the whole body loses the old text, so, like deleting,
        // only the user can allow it, never the model on its own.
        if (body !== undefined && changes.body !== undefined) {
          if (!canConfirm(server)) {
            return errorResult(
              "This app can't show confirmation prompts (MCP elicitation), so Maple Leaf " +
                "won't replace a whole note here. Use append or find/replaceWith instead."
            );
          }
          const question = replaceBodyQuestion(before.title, before.notebookPath, oldBody.length);
          if (!(await confirm(server, question, "Yes, replace it"))) {
            const result: UpdateNoteResult = { updated: false, note: before };
            return {
              content: [
                {
                  type: "text",
                  text: `The user didn't confirm, so note "${before.title}" was not changed.`,
                },
              ],
              structuredContent: result,
            };
          }
        }

        const note = toNote(await joplin.updateNote(noteId, changes), notebooks);
        const what = [
          ...(changes.title ? [`renamed from "${before.title}"`] : []),
          ...(changes.body !== undefined ? [bodyChange] : []),
        ];
        const result: UpdateNoteResult = { updated: true, note };
        return {
          content: [
            {
              type: "text",
              text: `Updated note "${note.title}" in "${note.notebookPath}" (id: ${note.id}): ${what.join(", ")}.`,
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
