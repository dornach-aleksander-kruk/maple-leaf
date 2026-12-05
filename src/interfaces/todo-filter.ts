/** Which to-dos list_todos keeps, in the form the pure filter logic takes. */
export interface TodoFilter {
  status: "open" | "done" | "all";
  /** Only to-dos in these notebooks; undefined means everywhere. */
  notebookIds?: Set<string>;
  /** Only to-dos due before this moment (ms since the epoch). */
  dueBefore?: number;
}
