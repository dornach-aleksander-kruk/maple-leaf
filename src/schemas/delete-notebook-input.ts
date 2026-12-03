import { z } from "zod";

// What the model passes to delete_notebook.
export const deleteNotebookInputSchema = z.object({
  notebookId: z
    .string()
    .trim()
    .min(1, "Notebook id can't be empty")
    .describe("Id of the notebook to delete, from list_notebooks"),
});

export type DeleteNotebookInput = z.infer<typeof deleteNotebookInputSchema>;
