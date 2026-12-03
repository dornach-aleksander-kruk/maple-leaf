import { z } from "zod";
import { notebookSchema } from "./notebook.js";

// What delete_notebook returns when it got as far as asking the user,
// whether they said yes or no.
export const deleteNotebookResultSchema = z.object({
  deleted: z.boolean().describe("false when the user didn't confirm"),
  notebook: notebookSchema,
  noteCount: z.number().describe("Notes in the notebook, including its sub-notebooks"),
  subNotebookCount: z.number().describe("Sub-notebooks at any depth"),
});

export type DeleteNotebookResult = z.infer<typeof deleteNotebookResultSchema>;
