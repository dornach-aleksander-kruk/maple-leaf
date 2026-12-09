// Fixed values used across Maple Leaf, kept in one place so they're easy
// to find and change.

/**
 * How long one request to Joplin may take before we give up, unless
 * JOPLIN_TIMEOUT_MS says otherwise. Without a limit, a Joplin that accepts
 * the connection but never answers (still starting, hung) would leave the
 * tool call hanging forever. It's per request, not per tool: tools that
 * fetch page after page get this long for each page.
 */
export const DEFAULT_REQUEST_TIMEOUT_MS = 10_000;

/** Where the user finds the Data API token, for error messages. */
export const TOKEN_HELP =
  "Find it in Joplin (desktop: Tools → Options → Web Clipper, " +
  "terminal: `joplin config api.token`) and set JOPLIN_TOKEN in the MCP server's env.";

/** How the user turns the Data API on, for error messages. */
export const DATA_API_HELP =
  "Is Joplin running with the Data API on? Desktop: Tools → Options → Web Clipper → " +
  "Enable Web Clipper Service. Terminal: `joplin server start`.";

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
