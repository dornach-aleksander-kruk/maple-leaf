import { describe, expect, it } from "vitest";
import { getNoteInputSchema } from "../../src/schemas/get-note-input.js";
import { formatNote } from "../../src/tools/get-note.js";

const note = {
  id: "n1",
  title: "TODO List",
  notebookId: "d",
  notebookPath: "Work / Dornach",
  updatedTime: "2026-11-20T06:25:31.869Z",
};

describe("formatNote", () => {
  it("puts a header with the notebook, date and id above the body", () => {
    expect(formatNote(note, "- [ ] read mail\n- [x] stand-up\n")).toBe(
      "# TODO List\n" +
        "Notebook: Work / Dornach | updated 2026-11-20 | id: n1\n\n" +
        "- [ ] read mail\n- [x] stand-up\n"
    );
  });

  it("keeps the body exactly as saved, code blocks and blank lines included", () => {
    const body = "Intro\n\n\n```ts\n  const a = 1;\n```\n";
    expect(formatNote(note, body).endsWith(`\n\n${body}`)).toBe(true);
  });

  it("says when the note is empty", () => {
    expect(formatNote(note, "")).toMatch(/\n\n\(This note is empty\.\)$/);
    expect(formatNote(note, "  \n ")).toMatch(/\(This note is empty\.\)$/);
  });
});

describe("getNoteInputSchema", () => {
  it("needs a non-blank note id", () => {
    expect(getNoteInputSchema.parse({ noteId: " n1 " })).toEqual({ noteId: "n1" });
    expect(getNoteInputSchema.safeParse({ noteId: " " }).success).toBe(false);
    expect(getNoteInputSchema.safeParse({}).success).toBe(false);
  });
});
