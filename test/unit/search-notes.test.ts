import { describe, expect, it } from "vitest";
import { searchNotesInputSchema } from "../../src/schemas/search-notes-input.js";
import { formatFound } from "../../src/tools/search-notes.js";

const note = (id: string, title: string, excerpt = "") => ({
  id,
  title,
  notebookId: "k",
  notebookPath: "Backend / Kafka",
  updatedTime: "2026-12-04T10:00:00.000Z",
  excerpt,
});

describe("formatFound", () => {
  it("lists notes with their notebook, date and excerpt", () => {
    expect(formatFound([note("1", "Topics", "Partitions and offsets"), note("2", "Empty")], false, "kafka"))
      .toBe(
        `Found 2 notes for "kafka":\n` +
          `- Topics (id: 1) in Backend / Kafka, updated 2026-12-04\n` +
          `  Partitions and offsets\n` +
          `- Empty (id: 2) in Backend / Kafka, updated 2026-12-04`
      );
  });

  it("says when nothing was found", () => {
    expect(formatFound([], false, "kafka")).toBe(`No notes found for "kafka".`);
    expect(formatFound([], false)).toBe("No notes found in this notebook.");
  });

  it("says when there are more results than returned", () => {
    expect(formatFound([note("1", "Topics")], true, "kafka")).toMatch(
      /^Found 1 note for "kafka":[\s\S]*There are more matches/
    );
  });
});

describe("searchNotesInputSchema", () => {
  it("defaults the limit to 20", () => {
    expect(searchNotesInputSchema.parse({ query: "kafka" })).toEqual({ query: "kafka", limit: 20 });
  });

  it("rejects a limit outside 1-100", () => {
    expect(searchNotesInputSchema.safeParse({ query: "x", limit: 0 }).success).toBe(false);
    expect(searchNotesInputSchema.safeParse({ query: "x", limit: 101 }).success).toBe(false);
  });

  it("rejects a blank query", () => {
    expect(searchNotesInputSchema.safeParse({ query: "  " }).success).toBe(false);
  });
});
