import type { JoplinNote } from "./interfaces/joplin-note.js";
import type { Notebook } from "./schemas/notebook.js";
import type { Note } from "./schemas/note.js";
import { sameTitle } from "./titles.js";

/** Shown when a note points at a notebook we don't know (broken data). */
const UNKNOWN_NOTEBOOK = "(unknown notebook)";

/** A Joplin note as the tools return it, with its notebook's full path. */
export function toNote(note: JoplinNote, notebooks: Notebook[]): Note {
  const notebook = notebooks.find((n) => n.id === note.parent_id);
  return {
    id: note.id,
    title: note.title,
    notebookId: note.parent_id,
    notebookPath: notebook?.path ?? UNKNOWN_NOTEBOOK,
    updatedTime: new Date(note.updated_time).toISOString(),
  };
}

/**
 * A note with the same title (case and surrounding spaces ignored), if there
 * is one. Used to keep the model from saving the same note twice.
 */
export function findSameTitle(notes: JoplinNote[], title: string): JoplinNote | undefined {
  return notes.find((n) => sameTitle(n.title, title));
}

// Joplin filters like `tag:` or `created:` match metadata, not text, so
// there's nothing to highlight for them. `title:` and `body:` match text.
const TEXT_FILTERS = new Set(["title", "body", "any"]);

/**
 * The plain words and phrases of a Joplin search query, to find in a note's
 * body: `"consumer groups" kafk* -old tag:work` → ["consumer groups", "kafk"].
 */
export function searchTerms(query: string): string[] {
  const terms: string[] = [];
  // An optional "-", an optional "filter:", then a "quoted phrase" or a word.
  const token = /(-?)(?:([a-z_]+):)?(?:"([^"]*)"|(\S+))/gi;
  for (const [, minus, filter, phrase, word] of query.matchAll(token)) {
    if (minus) continue; // excluded words aren't in the note
    if (filter && !TEXT_FILTERS.has(filter.toLowerCase())) continue;
    const term = (phrase ?? word ?? "").replace(/\*+$/, "").trim();
    if (term) terms.push(term);
  }
  return terms;
}

/**
 * A short piece of the body around the first term found in it, or the start
 * of the body if none is found. Whitespace is collapsed, so it fits on a line.
 */
export function excerpt(body: string, terms: string[], maxLength = 160): string {
  const text = body.replace(/\s+/g, " ").trim();
  if (text.length <= maxLength) return text;

  const lower = text.toLowerCase();
  const hits = terms.map((t) => lower.indexOf(t.toLowerCase())).filter((i) => i >= 0);
  // Some context before the match helps reading it; 40 characters is a few words.
  const first = hits.length ? Math.min(...hits) : 0;
  const start = Math.max(0, Math.min(first - 40, text.length - maxLength));
  const end = start + maxLength;

  return (start > 0 ? "…" : "") + text.slice(start, end).trim() + (end < text.length ? "…" : "");
}
