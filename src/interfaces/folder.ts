/** A notebook as the Joplin Data API returns it (the API calls them "folders"). */
export interface Folder {
  id: string;
  title: string;
  /** Empty string for top-level notebooks. */
  parent_id: string;
}
