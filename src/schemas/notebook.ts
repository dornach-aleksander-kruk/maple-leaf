import { z } from "zod";

// A notebook with its full path, e.g. "Backend / Node.js".
// The path gives the model the context it needs to pick the right place,
// the id is what later tools (create note, move note) will take.
export const notebookSchema = z.object({
  id: z.string(),
  title: z.string(),
  path: z.string().describe('Full path from the top, e.g. "Backend / Node.js"'),
  parentId: z.string().nullable().describe("null for top-level notebooks"),
});

/** Inferred from the schema, so the type and the tool's outputSchema can't drift apart. */
export type Notebook = z.infer<typeof notebookSchema>;
