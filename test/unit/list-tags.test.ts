import { describe, expect, it } from "vitest";
import type { Tag } from "../../src/schemas/tag.js";
import { toTags } from "../../src/tags.js";
import { formatTags } from "../../src/tools/list-tags.js";

describe("toTags", () => {
  it("sorts tags A-Z and adds their note counts", () => {
    const tags = toTags(
      [
        { id: "2", title: "kafka" },
        { id: "1", title: "docker" },
      ],
      new Map([
        ["1", 3],
        ["2", 1],
      ])
    );

    expect(tags).toEqual([
      { id: "1", title: "docker", noteCount: 3 },
      { id: "2", title: "kafka", noteCount: 1 },
    ]);
  });

  it("counts 0 notes for a tag missing from the counts", () => {
    expect(toTags([{ id: "1", title: "old" }], new Map())).toEqual([
      { id: "1", title: "old", noteCount: 0 },
    ]);
  });

  it("is empty when there are no tags", () => {
    expect(toTags([], new Map())).toEqual([]);
  });
});

describe("formatTags", () => {
  const tags: Tag[] = [
    { id: "1", title: "docker", noteCount: 1 },
    { id: "2", title: "kafka", noteCount: 0 },
  ];

  it("lists each tag with its id and note count, and says how to find its notes", () => {
    expect(formatTags(tags)).toBe(
      "2 tags, A-Z:\n" +
        "- docker (id: 1): 1 note\n" +
        "- kafka (id: 2): 0 notes\n" +
        'To find the notes with a tag, call search_notes with "tag:<name>".'
    );
  });

  it("says when there are no tags", () => {
    expect(formatTags([])).toBe("No tags yet.");
  });
});
