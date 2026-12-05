/** A note as the Joplin Data API returns it, limited to the fields we ask for. */
export interface JoplinNote {
  id: string;
  title: string;
  /** Id of the notebook the note is in. */
  parent_id: string;
  /** Milliseconds since the epoch. */
  updated_time: number;
  /** Markdown. Only there when we ask for the `body` field. */
  body?: string;
  /** 1 for a to-do, 0 for a plain note. */
  is_todo?: number;
  /** When a to-do is due (milliseconds since the epoch), or 0 when it has no due date. */
  todo_due?: number;
  /** When a to-do was ticked off (milliseconds since the epoch), or 0 while it's still open. */
  todo_completed?: number;
  /** 0, or when the note was moved to the trash. Only there when we ask for it. */
  deleted_time?: number;
}
