/** What update_todo sends to Joplin: only the fields that change. */
export interface TodoChanges {
  title?: string;
  /** Due time in ms since the epoch, or 0 to remove the due date. */
  todo_due?: number;
  /** When it was ticked off (ms since the epoch), or 0 to reopen it. */
  todo_completed?: number;
}
