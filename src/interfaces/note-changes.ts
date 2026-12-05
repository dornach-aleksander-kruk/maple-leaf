/** What update_note sends to Joplin: only the fields that change. */
export interface NoteChanges {
  title?: string;
  /** Markdown; the whole new body. */
  body?: string;
}
