// Fixed values used across Maple Leaf, kept in one place so they're easy
// to find and change.

/** How long to wait for the user to answer a confirmation prompt before giving up (and not deleting). */
export const ANSWER_TIMEOUT_MS = 10 * 60 * 1000;

/**
 * The note fields the tools ask Joplin for, including the body for excerpts
 * and the to-do flags (a Joplin to-do is a note with is_todo set).
 */
export const NOTE_FIELDS = "id,title,parent_id,updated_time,body,is_todo,todo_due,todo_completed";

/**
 * The fields list_todos asks Joplin for: no body, since a listing doesn't
 * show it and every note is fetched. deleted_time lets us drop the trash.
 */
export const TODO_FIELDS = "id,title,parent_id,updated_time,is_todo,todo_due,todo_completed,deleted_time";

/** The note fields list_trash asks Joplin for: enough to say what it was and when it went. */
export const TRASH_NOTE_FIELDS = "id,title,parent_id,updated_time,is_todo,deleted_time";

/** Shown by get_note in place of an empty body, so the model doesn't mistake it for a failure. */
export const EMPTY_NOTE = "(This note is empty.)";

/** Shown when a note points at a notebook we don't know (broken data). */
export const UNKNOWN_NOTEBOOK = "(unknown notebook)";

/** How long a search_notes excerpt is at most, in characters. */
export const EXCERPT_LENGTH = 160;

/** How much text to show before the match in an excerpt; a few words of context help reading it. */
export const EXCERPT_CONTEXT = 40;

/**
 * Joplin search filters that match text, so their values are worth
 * highlighting in an excerpt. Filters like `tag:` or `created:` match
 * metadata, so there's nothing to highlight for them.
 */
export const TEXT_FILTERS = new Set(["title", "body", "any"]);

/** Most tags tag_note and untag_note take in one call; more is likely a mistake. */
export const MAX_TAGS_PER_CALL = 20;
