// Helpers for what a tool sends back.

/**
 * A failed call. isError tells the model the call didn't work, so it can
 * explain or try something else instead of reading the message as data.
 */
export const errorResult = (text: string) => ({
  content: [{ type: "text" as const, text }],
  isError: true,
});

/** "1 note", "3 notes". */
export const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`;
