import { describe, expect, it } from "vitest";
import { tagNoteInputSchema } from "../../src/schemas/tag-note-input.js";
import { normalizeTagName, planTagging, uniqueTagNames } from "../../src/tags.js";
import { tagSummary } from "../../src/tools/tag-note.js";

const kafka = { id: "k", title: "kafka" };
const docker = { id: "d", title: "docker" };

describe("normalizeTagName / uniqueTagNames", () => {
  it("trims and lower-cases, like Joplin does", () => {
    expect(normalizeTagName("  Kafka ")).toBe("kafka");
  });

  it("drops blanks and repeats, keeping the order", () => {
    expect(uniqueTagNames(["Kafka", "docker", " kafka", "  "])).toEqual(["kafka", "docker"]);
  });
});

describe("planTagging", () => {
  it("reuses an existing tag, ignoring case", () => {
    expect(planTagging(["Kafka"], [kafka, docker], [])).toEqual({
      alreadyThere: [],
      attach: [kafka],
      create: [],
    });
  });

  it("creates a tag nobody has yet", () => {
    expect(planTagging(["Redis"], [kafka], [])).toEqual({
      alreadyThere: [],
      attach: [],
      create: ["redis"],
    });
  });

  it("leaves tags the note already has alone", () => {
    expect(planTagging(["kafka", "docker"], [kafka, docker], [kafka])).toEqual({
      alreadyThere: ["kafka"],
      attach: [docker],
      create: [],
    });
  });

  it("treats accented names as different tags", () => {
    expect(planTagging(["notątki"], [{ id: "n", title: "notatki" }], []).create).toEqual(["notątki"]);
  });
});

describe("tagSummary", () => {
  const base = { noteId: "1", noteTitle: "Topics", added: [], created: [], alreadyThere: [], tags: [] };

  it("says what was added, which tags are new, and what the note has now", () => {
    expect(
      tagSummary({ ...base, added: ["kafka", "redis"], created: ["redis"], tags: ["kafka", "redis"] })
    ).toBe(
      'Tagged note "Topics" with "kafka", "redis" (new tag: "redis").\n' +
        'Its tags now: "kafka", "redis".'
    );
  });

  it("says when the note already had the tags", () => {
    expect(tagSummary({ ...base, alreadyThere: ["kafka"], tags: ["kafka"] })).toBe(
      'Note "Topics" already had "kafka".\nIts tags now: "kafka".'
    );
  });
});

describe("tagNoteInputSchema", () => {
  it("needs a note id and 1-20 non-empty tag names", () => {
    expect(tagNoteInputSchema.safeParse({ noteId: "1", tags: ["kafka"] }).success).toBe(true);
    expect(tagNoteInputSchema.safeParse({ noteId: "1", tags: [] }).success).toBe(false);
    expect(tagNoteInputSchema.safeParse({ noteId: "1", tags: [" "] }).success).toBe(false);
    expect(tagNoteInputSchema.safeParse({ noteId: " ", tags: ["kafka"] }).success).toBe(false);
    const many = Array.from({ length: 21 }, (_, i) => `t${i}`);
    expect(tagNoteInputSchema.safeParse({ noteId: "1", tags: many }).success).toBe(false);
  });
});
