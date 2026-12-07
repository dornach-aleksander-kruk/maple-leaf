import { describe, expect, it } from "vitest";
import { deleteTagInputSchema } from "../../src/schemas/delete-tag-input.js";
import { findTag } from "../../src/tags.js";
import { deleteTagQuestion, inUseMessage } from "../../src/tools/delete-tag.js";

describe("findTag", () => {
  const tags = [
    { id: "k", title: "kafka" },
    { id: "n", title: "notatki" },
  ];

  it("finds a tag ignoring case and surrounding spaces", () => {
    expect(findTag(" Kafka ", tags)).toEqual({ id: "k", title: "kafka" });
  });

  it("finds nothing for a name no tag has, accents included", () => {
    expect(findTag("redis", tags)).toBeUndefined();
    expect(findTag("notątki", tags)).toBeUndefined();
  });
});

describe("deleteTagQuestion", () => {
  it("says it's for good, can't be restored, and what happens to notes in the trash", () => {
    expect(deleteTagQuestion({ id: "1", title: "kafak" })).toBe(
      'Delete tag "kafak" for good? No note uses it (notes in the trash that have it would ' +
        "come back without it). Joplin has no trash for tags, so it can't be restored, only " +
        "created again."
    );
  });
});

describe("inUseMessage", () => {
  it("says how many notes use the tag and how to free it", () => {
    const text = inUseMessage("kafka", 3);

    expect(text).toMatch(/^Tag "kafka" is on 3 notes, so Maple Leaf won't delete it/);
    expect(text).toMatch(/untag_note/);
    expect(text).toMatch(/"tag:kafka"/);
  });
});

describe("deleteTagInputSchema", () => {
  it("needs a non-empty tag name", () => {
    expect(deleteTagInputSchema.safeParse({ tag: "kafak" }).success).toBe(true);
    expect(deleteTagInputSchema.safeParse({ tag: "  " }).success).toBe(false);
  });
});
