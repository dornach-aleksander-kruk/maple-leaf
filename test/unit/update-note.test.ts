import { describe, expect, it } from "vitest";
import { appendText, countOccurrences, findSameTitle, replaceOnce } from "../../src/notes.js";
import { updateNoteInputSchema } from "../../src/schemas/update-note-input.js";
import { replaceBodyQuestion } from "../../src/tools/update-note.js";

describe("appendText", () => {
  it("adds the text on a new line, continuing a list at the end", () => {
    expect(appendText("- [ ] milk", "- [ ] bread")).toBe("- [ ] milk\n- [ ] bread");
    expect(appendText("- [ ] milk\n", "- [ ] bread")).toBe("- [ ] milk\n- [ ] bread");
  });

  it("keeps an empty line the caller asked for, and fills an empty note", () => {
    expect(appendText("Intro.", "\nNew paragraph.")).toBe("Intro.\n\nNew paragraph.");
    expect(appendText("", "First line")).toBe("First line");
  });
});

describe("countOccurrences", () => {
  it("counts exact, non-overlapping matches", () => {
    expect(countOccurrences("a-b-a-b", "a")).toBe(2);
    expect(countOccurrences("aaaa", "aa")).toBe(2);
    expect(countOccurrences("abc", "x")).toBe(0);
  });
});

describe("replaceOnce", () => {
  it("replaces text that occurs exactly once", () => {
    expect(replaceOnce("Port 8080, host a", "8080", "9090")).toEqual({ body: "Port 9090, host a" });
  });

  it("removes the text when replaced with nothing", () => {
    expect(replaceOnce("keep DROP keep", " DROP", "")).toEqual({ body: "keep keep" });
  });

  it("keeps $ patterns in the new text as typed", () => {
    expect(replaceOnce("price: X", "X", "$& $1 $$")).toEqual({ body: "price: $& $1 $$" });
  });

  it("refuses text that isn't there or occurs more than once", () => {
    expect(replaceOnce("abc", "x", "y")).toEqual({ error: expect.stringMatching(/isn't in the note/) });
    expect(replaceOnce("a a", "a", "b")).toEqual({ error: expect.stringMatching(/occurs 2 times/) });
  });
});

describe("findSameTitle when renaming", () => {
  const notes = [{ id: "1", title: "Topics", parent_id: "k", updated_time: 0 }];

  it("doesn't count the note being renamed", () => {
    expect(findSameTitle(notes, "topics", "1")).toBeUndefined();
    expect(findSameTitle(notes, "topics", "2")?.id).toBe("1");
  });
});

describe("replaceBodyQuestion", () => {
  it("names the note and says how much text would be lost", () => {
    expect(replaceBodyQuestion("Topics", "Backend / Kafka", 1234)).toBe(
      `Replace the whole text of note "Topics" in "Backend / Kafka"? ` +
        `The current text (1234 characters) will be overwritten.`
    );
  });
});

describe("updateNoteInputSchema", () => {
  it("keeps the body text exactly, but trims the title and id", () => {
    expect(
      updateNoteInputSchema.parse({ noteId: " n ", title: " T ", append: "  - x\n" })
    ).toEqual({ noteId: "n", title: "T", append: "  - x\n" });
  });

  it("allows an empty replaceWith and body, but not an empty find or append", () => {
    expect(updateNoteInputSchema.safeParse({ noteId: "n", find: "a", replaceWith: "" }).success).toBe(true);
    expect(updateNoteInputSchema.safeParse({ noteId: "n", body: "" }).success).toBe(true);
    expect(updateNoteInputSchema.safeParse({ noteId: "n", find: "" }).success).toBe(false);
    expect(updateNoteInputSchema.safeParse({ noteId: "n", append: "" }).success).toBe(false);
  });

  it("rejects a blank title or a missing id", () => {
    expect(updateNoteInputSchema.safeParse({ noteId: "n", title: " " }).success).toBe(false);
    expect(updateNoteInputSchema.safeParse({ title: "T" }).success).toBe(false);
  });
});
