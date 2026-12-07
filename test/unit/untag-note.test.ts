import { describe, expect, it } from "vitest";
import { untagNoteInputSchema } from "../../src/schemas/untag-note-input.js";
import { planUntagging } from "../../src/tags.js";
import { untagSummary } from "../../src/tools/untag-note.js";

const kafka = { id: "k", title: "kafka" };
const draft = { id: "d", title: "draft" };

describe("planUntagging", () => {
  it("finds the note's tags whatever the case, and lists the ones it doesn't have", () => {
    expect(planUntagging(["Draft", "redis", "draft"], [kafka, draft])).toEqual({
      remove: [draft],
      notOnNote: ["redis"],
    });
  });

  it("has nothing to remove from a note without tags", () => {
    expect(planUntagging(["kafka"], [])).toEqual({ remove: [], notOnNote: ["kafka"] });
  });
});

describe("untagSummary", () => {
  const base = { noteId: "1", noteTitle: "Topics", removed: [], notOnNote: [], tags: [] };

  it("says what was removed and what's left", () => {
    expect(untagSummary({ ...base, removed: ["draft"], tags: ["kafka"] })).toBe(
      'Removed "draft" from note "Topics".\nIts tags now: "kafka".'
    );
  });

  it("says which tags the note didn't have, and when none are left", () => {
    expect(untagSummary({ ...base, notOnNote: ["redis"] })).toBe(
      'Note "Topics" didn\'t have "redis".\nIts tags now: none.'
    );
  });
});

describe("untagNoteInputSchema", () => {
  it("needs a note id and at least one non-empty tag name", () => {
    expect(untagNoteInputSchema.safeParse({ noteId: "1", tags: ["draft"] }).success).toBe(true);
    expect(untagNoteInputSchema.safeParse({ noteId: "1", tags: [] }).success).toBe(false);
    expect(untagNoteInputSchema.safeParse({ noteId: "1", tags: [""] }).success).toBe(false);
  });
});
