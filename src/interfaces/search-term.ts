/** A word or phrase from a search query, to look for in a note's text. */
export interface SearchTerm {
  /** The word or phrase, without quotes or a trailing `*`. */
  text: string;
  /** True for `kafk*`: matches words that start with text, not just the whole word. */
  prefix: boolean;
}
