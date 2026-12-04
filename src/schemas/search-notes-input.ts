import { z } from "zod";

// What the model passes to search_notes. At least one of query and
// notebookId is needed; the tool checks that, because a zod refinement
// would not show up in the JSON schema the model sees anyway.
export const searchNotesInputSchema = z.object({
  query: z
    .string()
    .trim()
    .min(1)
    .optional()
    .describe(
      "Joplin search query. Words match anywhere (all must match), " +
        '"quoted phrases" match exactly, kafk* matches prefixes, ' +
        "title:word or body:word limits where to look, -word excludes. " +
        "Leave out to list the notes in notebookId."
    ),
  notebookId: z
    .string()
    .trim()
    .min(1)
    .optional()
    .describe(
      "Only look in this notebook and its sub-notebooks (id from list_notebooks). " +
        "Leave out to search everywhere."
    ),
  limit: z
    .number()
    .int()
    .min(1)
    .max(100)
    .default(20)
    .describe("Most notes to return, 1-100 (default 20)"),
});

export type SearchNotesInput = z.infer<typeof searchNotesInputSchema>;
