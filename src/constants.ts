// Fixed values used across Maple Leaf, kept in one place so they're easy
// to find and change.

/** How long to wait for the user to answer a confirmation prompt before giving up (and not deleting). */
export const ANSWER_TIMEOUT_MS = 10 * 60 * 1000;

/** The note fields the tools ask Joplin for, including the body for excerpts. */
export const NOTE_FIELDS = "id,title,parent_id,updated_time,body";

/** Shown by get_note in place of an empty body, so the model doesn't mistake it for a failure. */
export const EMPTY_NOTE = "(This note is empty.)";

/** Shown when a note points at a notebook we don't know (broken data). */
export const UNKNOWN_NOTEBOOK = "(unknown notebook)";

/**
 * Joplin search filters that match text, so their values are worth
 * highlighting in an excerpt. Filters like `tag:` or `created:` match
 * metadata, so there's nothing to highlight for them.
 */
export const TEXT_FILTERS = new Set(["title", "body", "any"]);
