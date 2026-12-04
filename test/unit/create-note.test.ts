import { describe, expect, it } from "vitest";
import { findSameTitle } from "../../src/notes.js";
import { createNoteInputSchema } from "../../src/schemas/create-note-input.js";

const note = (id: string, title: string) => ({ id, title, parent_id: "k", updated_time: 0 });

describe("findSameTitle", () => {
  const notes = [note("1", "Kafka topics"), note("2", "Offsets")];

  it("finds a note with the same title, ignoring case and surrounding spaces", () => {
    expect(findSameTitle(notes, "  kafka TOPICS ")?.id).toBe("1");
  });

  it("finds nothing when no title matches", () => {
    expect(findSameTitle(notes, "Kafka topic")).toBeUndefined();
    expect(findSameTitle([], "Offsets")).toBeUndefined();
  });
});

describe("createNoteInputSchema", () => {
  it("trims the title and defaults the body to empty", () => {
    expect(createNoteInputSchema.parse({ title: " Topics ", notebookId: "k" })).toEqual({
      title: "Topics",
      body: "",
      notebookId: "k",
    });
  });

  it("keeps the body exactly as given, Markdown and whitespace included", () => {
    const body = "# Topics\n\n- partitions\n- offsets\n";
    expect(createNoteInputSchema.parse({ title: "T", body, notebookId: "k" }).body).toBe(body);
  });

  it("rejects a blank title or a missing notebook", () => {
    expect(createNoteInputSchema.safeParse({ title: "  ", notebookId: "k" }).success).toBe(false);
    expect(createNoteInputSchema.safeParse({ title: "T" }).success).toBe(false);
  });
});
