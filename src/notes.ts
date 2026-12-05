import { EXCERPT_CONTEXT, EXCERPT_LENGTH, TEXT_FILTERS, UNKNOWN_NOTEBOOK } from "./constants.js";
import type { BodyEdit } from "./interfaces/body-edit.js";
import type { JoplinNote } from "./interfaces/joplin-note.js";
import type { SearchTerm } from "./interfaces/search-term.js";
import type { Notebook } from "./schemas/notebook.js";
import type { Note } from "./schemas/note.js";
import { sameTitle } from "./titles.js";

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
export function findSameTitle(
  notes: JoplinNote[],
  title: string,
  exceptId?: string
): JoplinNote | undefined {
  return notes.find((n) => n.id !== exceptId && sameTitle(n.title, title));
}

/**
 * The body with text added on a new line at the end. Only a single line
 * break is added, so a "- [ ] item" continues a list at the end of the note;
 * the model adds an empty line itself when it wants a new paragraph.
 */
export function appendText(body: string, text: string): string {
  if (!body) return text;
  return body.endsWith("\n") ? body + text : `${body}\n${text}`;
}

/** How many times `find` occurs in `text`, without overlaps. */
export function countOccurrences(text: string, find: string): number {
  return text.split(find).length - 1;
}

/**
 * The body with one exact piece of text replaced. It must occur exactly
 * once: replacing the wrong one of two matches would silently damage the note.
 */
export function replaceOnce(body: string, find: string, replaceWith: string): BodyEdit {
  const count = countOccurrences(body, find);
  if (count === 0) {
    return { error: "The text to find isn't in the note. Call get_note and copy it exactly." };
  }
  if (count > 1) {
    return {
      error: `The text to find occurs ${count} times. Include more of the surrounding text so it's unique.`,
    };
  }
  // A function as the replacement, so "$&" or "$1" in the new text stays as typed.
  return { body: body.replace(find, () => replaceWith) };
}

/**
 * The plain words and phrases of a Joplin search query, to find in a note's
 * text: `"consumer groups" kafk* -old tag:work` → "consumer groups" and the
 * prefix "kafk".
 */
export function searchTerms(query: string): SearchTerm[] {
  const terms: SearchTerm[] = [];
  // An optional "-", an optional "filter:", then a "quoted phrase" or a word.
  const token = /(-?)(?:([a-z_]+):)?(?:"([^"]*)"|(\S+))/gi;
  for (const [, minus, filter, phrase, word] of query.matchAll(token)) {
    if (minus) continue; // excluded words aren't in the note
    if (filter && !TEXT_FILTERS.has(filter.toLowerCase())) continue;
    const raw = (phrase ?? word ?? "").trim();
    const text = raw.replace(/\*+$/, "").trim();
    if (text) terms.push({ text, prefix: text !== raw });
  }
  return terms;
}

// A letter, digit or underscore in any alphabet: what a word is made of.
const WORD_CHAR = "[\\p{L}\\p{N}_]";

/**
 * A regex that finds the term as a whole word (or, for `kafk*`, at the start
 * of a word), case ignored. Plain substring search would find "todo" inside
 * "toDomain" and show the model an excerpt that has nothing to do with the query.
 */
function termRegex({ text, prefix }: SearchTerm): RegExp {
  const escaped = text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const end = prefix ? "" : `(?!${WORD_CHAR})`;
  return new RegExp(`(?<!${WORD_CHAR})${escaped}${end}`, "iu");
}

/** True when any of the terms is a word in the title. */
export function titleMatches(title: string, terms: SearchTerm[]): boolean {
  return terms.some((term) => termRegex(term).test(title));
}

/**
 * Notes with a term in the title first, everything else after, each group in
 * the order it came in (Joplin's relevance). Someone searching "todo" most
 * likely wants the note called "TODO List", not one with "todo" in a code comment.
 */
export function titleMatchesFirst<T extends { title: string }>(notes: T[], terms: SearchTerm[]): T[] {
  const inTitle = notes.filter((n) => titleMatches(n.title, terms));
  const rest = notes.filter((n) => !titleMatches(n.title, terms));
  return [...inTitle, ...rest];
}

/**
 * A short piece of the body, whitespace collapsed so it fits on a line.
 *
 * It starts at the first term found in the body as a whole word. When the
 * note was found by its title, or no term is in the body, it starts at the
 * beginning instead: the start says best what a note is about.
 */
export function excerpt(body: string, terms: SearchTerm[], title = ""): string {
  const text = body.replace(/\s+/g, " ").trim();
  if (text.length <= EXCERPT_LENGTH) return text;

  let first = 0;
  if (!titleMatches(title, terms)) {
    const hits = terms.map((t) => text.search(termRegex(t))).filter((i) => i >= 0);
    if (hits.length) first = Math.min(...hits);
  }
  const start = Math.max(0, Math.min(first - EXCERPT_CONTEXT, text.length - EXCERPT_LENGTH));
  const end = start + EXCERPT_LENGTH;

  return (start > 0 ? "…" : "") + text.slice(start, end).trim() + (end < text.length ? "…" : "");
}
