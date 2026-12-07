/** A tag as the Joplin Data API returns it, limited to the fields we ask for. */
export interface JoplinTag {
  id: string;
  /** Joplin stores tag titles in lower case. */
  title: string;
}
