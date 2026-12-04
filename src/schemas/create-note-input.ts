import { z } from "zod";

// What the model passes to create_note.
export const createNoteInputSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, "Title can't be empty")
    .max(255)
    .describe('Title of the note, e.g. "Kafka consumer groups"'),
  body: z
    .string()
    .default("")
    .describe("Content of the note in Markdown (Joplin renders it). Can be left out for an empty note."),
  notebookId: z
    .string()
    .trim()
    .min(1, "Notebook id can't be empty")
    .describe("Id of the notebook to save it in, from list_notebooks"),
});

export type CreateNoteInput = z.infer<typeof createNoteInputSchema>;
