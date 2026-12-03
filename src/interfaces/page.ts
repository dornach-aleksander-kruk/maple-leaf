/** Shape of a paginated list response from the Joplin Data API. */
export interface Page<T> {
  items: T[];
  has_more: boolean;
}
