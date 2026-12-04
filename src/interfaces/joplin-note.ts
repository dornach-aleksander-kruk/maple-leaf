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
  /** 0, or when the note was moved to the trash. Only there when we ask for it. */
  deleted_time?: number;
}
