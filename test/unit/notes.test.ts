import { describe, expect, it } from "vitest";
import { excerpt, searchTerms, toNote } from "../../src/notes.js";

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

describe("searchTerms", () => {
  it("splits words and keeps quoted phrases together", () => {
    expect(searchTerms('kafka "consumer groups"')).toEqual(["kafka", "consumer groups"]);
  });

  it("drops the * of prefix searches", () => {
    expect(searchTerms("kafk*")).toEqual(["kafk"]);
  });

  it("skips excluded words and metadata filters, keeps text filters", () => {
    expect(searchTerms("-old tag:work notebook:Backend title:kafka body:offsets")).toEqual([
      "kafka",
      "offsets",
    ]);
  });

  it("handles letters outside ASCII", () => {
    expect(searchTerms("zażółć")).toEqual(["zażółć"]);
  });
});

describe("excerpt", () => {
  const long = `${"intro ".repeat(40)}the consumer group rebalances ${"outro ".repeat(40)}`;

  it("returns a short body whole, with whitespace collapsed", () => {
    expect(excerpt("Line one\n\n  line two", ["two"])).toBe("Line one line two");
  });

  it("returns an empty string for an empty body", () => {
    expect(excerpt("", ["kafka"])).toBe("");
  });

  it("centres on the first match, case ignored, and marks cut ends", () => {
    const result = excerpt(long, ["CONSUMER"], 80);
    expect(result).toMatch(/^….*the consumer group rebalances.*…$/);
    expect(result.length).toBeLessThanOrEqual(82); // 80 plus the two "…"
  });

  it("starts at the beginning when no term is in the body", () => {
    const result = excerpt(long, ["missing"], 80);
    expect(result.startsWith("intro intro")).toBe(true);
    expect(result.endsWith("…")).toBe(true);
  });

  it("doesn't cut off the end when the match is near it", () => {
    const result = excerpt(`${"a ".repeat(100)}last word`, ["word"], 50);
    expect(result).toMatch(/^….*last word$/);
  });
});
