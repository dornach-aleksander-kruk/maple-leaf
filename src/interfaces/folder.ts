/** A notebook as the Joplin Data API returns it (the API calls them "folders"). */
export interface Folder {
  id: string;
  title: string;
  /** Empty string for top-level notebooks. */
  parent_id: string;
  /** 0, or when the notebook was moved to the trash. Only there when we ask for it. */
  deleted_time?: number;
}
