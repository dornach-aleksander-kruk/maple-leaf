import { z } from "zod";

// One thing in Joplin's trash, as list_trash returns it. A notebook comes
// with counts of what went to the trash with it, instead of every note in
// it listed one by one.
export const trashItemSchema = z.object({
  type: z.enum(["notebook", "note", "todo"]),
  id: z.string(),
  title: z.string(),
  path: z
    .string()
    .describe(
      "Where it was: for a notebook its own full path, for a note or to-do the full path " +
        'of its notebook, e.g. "Backend / Kafka"'
    ),
  deletedTime: z.string().describe("When it went to the trash, ISO 8601 in the user's local time zone"),
  notebookCount: z
    .number()
    .optional()
    .describe("Only for a notebook: how many sub-notebooks went to the trash with it"),
  noteCount: z
    .number()
    .optional()
    .describe("Only for a notebook: how many notes and to-dos went with it, sub-notebooks included"),
});

export type TrashItem = z.infer<typeof trashItemSchema>;
