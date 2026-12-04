import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { JoplinNote } from "../interfaces/joplin-note.js";
import type { JoplinClient } from "../joplin-client.js";
import { descendantIds, toNotebooks } from "../notebook-tree.js";
import { excerpt, searchTerms, titleMatchesFirst, toNote } from "../notes.js";
import { foundNoteSchema, type FoundNote } from "../schemas/found-note.js";
import { searchNotesInputSchema } from "../schemas/search-notes-input.js";
import { errorResult, plural } from "../tool-result.js";

/** Plain-text list for the model to read: one note per entry, excerpt below. */
export function formatFound(notes: FoundNote[], hasMore: boolean, query?: string): string {
  const what = query ? `for "${query}"` : "in this notebook";
  if (notes.length === 0) return `No notes found ${what}.`;

  const lines = notes.map((n) => {
    const head = `- ${n.title} (id: ${n.id}) in ${n.notebookPath}, updated ${n.updatedTime.slice(0, 10)}`;
    return n.excerpt ? `${head}\n  ${n.excerpt}` : head;
  });
  const more = hasMore
    ? "\nThere are more matches. Narrow the query, pick a notebook, or raise the limit."
    : "";
  return `Found ${plural(notes.length, "note")} ${what}:\n${lines.join("\n")}${more}`;
}

/** Most recently changed first, which is what a "what's in here" listing wants. */
const newestFirst = (a: JoplinNote, b: JoplinNote) => b.updated_time - a.updated_time;

export function registerSearchNotes(server: McpServer, joplin: JoplinClient) {
  server.registerTool(
    "search_notes",
    {
      title: "Search Notes",
      description:
        "Find notes in Joplin by words in their title or body, optionally only inside " +
        "one notebook (with its sub-notebooks). Without a query, lists the notes in that " +
        "notebook, newest first (titles only, no excerpts). Notes with a matching title " +
        "come first. Call this when the user asks what they wrote about " +
        "something, before creating a note (to check there isn't one on the topic already), " +
        "and to get the note id that move_note and delete_note need. Each result has the " +
        "note's notebook path, and search results a short excerpt; call get_note to read " +
        "a note in full. " +
        // Joplin matches words, not meanings, and every word must be in the
        // note. "linux react native" misses a note that says "natywne", so
        // without this hint the model gives up after one empty search.
        "Every word of the query must be in the note, and words match literally, not by " +
        "meaning. If nothing is found, try again with fewer words, synonyms, or the same " +
        "words in another language: notes may be written in a different language than " +
        "the user's question. " +
        "Notes in the trash aren't searched, and " +
        "a note saved in the last few seconds may not be found yet.",
      inputSchema: searchNotesInputSchema,
      outputSchema: { notes: z.array(foundNoteSchema), hasMore: z.boolean() },
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async ({ query, notebookId, limit }) => {
      try {
        if (!query && !notebookId) {
          return errorResult("Give a query, a notebookId, or both.");
        }

        const folders = await joplin.listFolders();
        const notebooks = toNotebooks(folders);
        if (notebookId && !notebooks.some((n) => n.id === notebookId)) {
          return errorResult(
            `No notebook with id ${notebookId}. Call list_notebooks to get valid ids.`
          );
        }
        // The notebook and everything inside it, or undefined for "everywhere".
        const scope = notebookId
          ? new Set([notebookId, ...descendantIds(folders, notebookId)])
          : undefined;

        // Collect one more than the limit, just to know whether there are more.
        let found: JoplinNote[] = [];
        if (query) {
          // Joplin's search can't filter by notebook id, so we filter here,
          // page by page, and stop as soon as we have enough.
          for (let page = 1; found.length <= limit; page++) {
            const result = await joplin.searchNotes(query, page);
            found.push(...result.items.filter((n) => !scope || scope.has(n.parent_id)));
            if (!result.has_more) break;
          }
        } else {
          const perNotebook = await Promise.all([...scope!].map((id) => joplin.listNotes(id)));
          found = perNotebook.flat().sort(newestFirst);
        }

        const hasMore = found.length > limit;
        let notes: FoundNote[];
        if (query) {
          const terms = searchTerms(query);
          // Ranking covers every note fetched (at least Joplin's first page
          // of 100), not just the ones returned, so a title match further
          // down still makes it to the top.
          notes = titleMatchesFirst(found, terms)
            .slice(0, limit)
            .map((n) => ({ ...toNote(n, notebooks), excerpt: excerpt(n.body ?? "", terms, n.title) }));
        } else {
          notes = found.slice(0, limit).map((n) => toNote(n, notebooks));
        }

        return {
          content: [{ type: "text", text: formatFound(notes, hasMore, query) }],
          structuredContent: { notes, hasMore },
        };
      } catch (error) {
        return errorResult((error as Error).message);
      }
    }
  );
}
