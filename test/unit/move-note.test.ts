import { describe, expect, it } from "vitest";
import { moveNoteInputSchema } from "../../src/schemas/move-note-input.js";
import { moveSummary } from "../../src/tools/move-note.js";

const note = (notebookPath: string) => ({
  id: "n",
  title: "Topics",
  notebookId: "k",
  notebookPath,
  updatedTime: "2026-12-04T10:00:00.000Z",
});

describe("moveSummary", () => {
  it("says where the note was and where it is now", () => {
    expect(
      moveSummary({ moved: true, note: note("Backend / Kafka"), fromNotebookPath: "Inbox" })
    ).toBe(`Moved note "Topics" from "Inbox" to "Backend / Kafka".`);
  });

  it("says when there was nothing to move", () => {
    expect(
      moveSummary({ moved: false, note: note("Inbox"), fromNotebookPath: "Inbox" })
    ).toBe(`Note "Topics" is already in "Inbox", nothing to move.`);
  });
});

describe("moveNoteInputSchema", () => {
  it("needs both ids, trimmed", () => {
    expect(moveNoteInputSchema.parse({ noteId: " n ", notebookId: "k " })).toEqual({
      noteId: "n",
      notebookId: "k",
    });
    expect(moveNoteInputSchema.safeParse({ noteId: "n" }).success).toBe(false);
    expect(moveNoteInputSchema.safeParse({ noteId: " ", notebookId: "k" }).success).toBe(false);
  });
});
