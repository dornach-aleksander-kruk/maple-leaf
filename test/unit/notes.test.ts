import { describe, expect, it } from "vitest";
import { excerpt, searchTerms, titleMatches, titleMatchesFirst, toNote } from "../../src/notes.js";

describe("toNote", () => {
  const notebooks = [{ id: "k", title: "Kafka", path: "Backend / Kafka", parentId: "b" }];

  it("adds the notebook's full path and an ISO date", () => {
    expect(
      toNote({ id: "n", title: "Topics", parent_id: "k", updated_time: Date.UTC(2026, 11, 4) }, notebooks)
    ).toEqual({
      id: "n",
      title: "Topics",
      notebookId: "k",
      notebookPath: "Backend / Kafka",
      updatedTime: "2026-12-04T00:00:00.000Z",
    });
  });

  it("copes with a notebook it doesn't know", () => {
    const note = toNote({ id: "n", title: "T", parent_id: "gone", updated_time: 0 }, notebooks);
    expect(note.notebookPath).toBe("(unknown notebook)");
  });
});

const word = (text: string) => ({ text, prefix: false });
const prefix = (text: string) => ({ text, prefix: true });

describe("searchTerms", () => {
  it("splits words and keeps quoted phrases together", () => {
    expect(searchTerms('kafka "consumer groups"')).toEqual([word("kafka"), word("consumer groups")]);
  });

  it("marks prefix searches and drops their *", () => {
    expect(searchTerms("kafk*")).toEqual([prefix("kafk")]);
  });

  it("skips excluded words and metadata filters, keeps text filters", () => {
    expect(searchTerms("-old tag:work notebook:Backend title:kafka body:offsets")).toEqual([
      word("kafka"),
      word("offsets"),
    ]);
  });

  it("handles letters outside ASCII", () => {
    expect(searchTerms("zażółć")).toEqual([word("zażółć")]);
  });
});

describe("titleMatches", () => {
  it("matches whole words, case ignored", () => {
    expect(titleMatches("TODO List", [word("todo")])).toBe(true);
    expect(titleMatches("Dom ToDo", [word("todo")])).toBe(true);
  });

  it("doesn't match a word inside a longer one", () => {
    expect(titleMatches("toDomain mappers", [word("todo")])).toBe(false);
    expect(titleMatches("todos", [word("todo")])).toBe(false);
  });

  it("matches the start of a word for prefix terms", () => {
    expect(titleMatches("Kafka topics", [prefix("kafk")])).toBe(true);
    expect(titleMatches("Big Kafka", [prefix("afka")])).toBe(false);
  });

  it("treats letters outside ASCII as part of the word", () => {
    expect(titleMatches("Zażółć gęślą", [word("za")])).toBe(false);
    expect(titleMatches("Zażółć gęślą", [word("gęślą")])).toBe(true);
  });

  it("matches phrases and terms with regex characters literally", () => {
    expect(titleMatches("Consumer groups in Kafka", [word("consumer groups")])).toBe(true);
    expect(titleMatches("C++ notes", [word("c++")])).toBe(true);
    expect(titleMatches("a.b", [word("a.b")])).toBe(true);
    expect(titleMatches("axb", [word("a.b")])).toBe(false);
  });
});

describe("titleMatchesFirst", () => {
  it("moves notes with a matching title to the front, keeping the order otherwise", () => {
    const notes = [{ title: "analiza city service" }, { title: "TODO List" }, { title: "NestJS" }, { title: "Dom ToDo" }];

    expect(titleMatchesFirst(notes, [word("todo")]).map((n) => n.title)).toEqual([
      "TODO List",
      "Dom ToDo",
      "analiza city service",
      "NestJS",
    ]);
  });
});

describe("excerpt", () => {
  const filler = (w: string) => `${w} `.repeat(40);
  const long = `${filler("intro")}the consumer group rebalances ${filler("outro")}`;

  it("returns a short body whole, with whitespace collapsed", () => {
    expect(excerpt("Line one\n\n  line two", [word("two")])).toBe("Line one line two");
  });

  it("returns an empty string for an empty body", () => {
    expect(excerpt("", [word("kafka")])).toBe("");
  });

  it("centres on the first match, case ignored, and marks cut ends", () => {
    const result = excerpt(long, [word("CONSUMER")]);
    expect(result).toMatch(/^….*the consumer group rebalances.*…$/);
    expect(result.length).toBeLessThanOrEqual(162); // 160 plus the two "…"
  });

  it("skips the term inside longer words and finds it as a whole word", () => {
    const body = `${filler("x")}toDomain() mapper ${filler("y")}set the note in TODO list ${filler("z")}`;
    const result = excerpt(body, [word("todo")]);
    expect(result).toContain("set the note in TODO list");
    expect(result).not.toContain("toDomain");
  });

  it("finds prefix terms at the start of a word", () => {
    expect(excerpt(long, [prefix("rebal")])).toContain("rebalances");
  });

  it("starts at the beginning when the title matched", () => {
    const result = excerpt(long, [word("consumer")], "Consumer notes");
    expect(result.startsWith("intro intro")).toBe(true);
  });

  it("starts at the beginning when no term is in the body as a word", () => {
    const result = excerpt(long, [word("consum")]);
    expect(result.startsWith("intro intro")).toBe(true);
    expect(result.endsWith("…")).toBe(true);
  });

  it("doesn't cut off the end when the match is near it", () => {
    const result = excerpt(`${"a ".repeat(200)}last word`, [word("word")]);
    expect(result).toMatch(/^….*last word$/);
  });
});
