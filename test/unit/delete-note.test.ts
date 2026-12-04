import { describe, expect, it } from "vitest";
import { deleteNoteInputSchema } from "../../src/schemas/delete-note-input.js";
import { deleteNoteQuestion } from "../../src/tools/delete-note.js";

describe("deleteNoteQuestion", () => {
  it("names the note and its notebook, and says it goes to the trash", () => {
    expect(deleteNoteQuestion("Topics", "Backend / Kafka")).toBe(
      `Delete note "Topics" from "Backend / Kafka"? It will be moved to Joplin's trash.`
    );
  });
});

describe("deleteNoteInputSchema", () => {
  it("needs a non-blank note id", () => {
    expect(deleteNoteInputSchema.parse({ noteId: " n " })).toEqual({ noteId: "n" });
    expect(deleteNoteInputSchema.safeParse({ noteId: "  " }).success).toBe(false);
    expect(deleteNoteInputSchema.safeParse({}).success).toBe(false);
  });
});
