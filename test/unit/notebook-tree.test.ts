import { describe, expect, it } from "vitest";
import { toNotebooks } from "../../src/notebook-tree.js";

const folder = (id: string, title: string, parent_id = "") => ({ id, title, parent_id });

describe("toNotebooks", () => {
  it("puts children right after their parent, siblings alphabetically", () => {
    const notebooks = toNotebooks([
      folder("l", "Linux"),
      folder("n", "Node.js", "b"),
      folder("b", "Backend"),
      folder("bo", "Backend-old"),
      folder("a", "AI"),
    ]);

    expect(notebooks.map((n) => n.path)).toEqual([
      "AI",
      "Backend",
      "Backend / Node.js",
      "Backend-old",
      "Linux",
    ]);
  });

  it("builds full paths for deep nesting", () => {
    const notebooks = toNotebooks([
      folder("c", "Kafka", "b"),
      folder("b", "Queues", "a"),
      folder("a", "Backend"),
    ]);

    expect(notebooks.at(-1)).toEqual({
      id: "c",
      title: "Kafka",
      path: "Backend / Queues / Kafka",
      parentId: "b",
    });
  });

  it("uses null as parentId for top-level notebooks", () => {
    expect(toNotebooks([folder("a", "AI")])[0].parentId).toBeNull();
  });

  it("treats a notebook with an unknown parent as top level", () => {
    const notebooks = toNotebooks([folder("x", "Orphan", "missing")]);
    expect(notebooks).toEqual([{ id: "x", title: "Orphan", path: "Orphan", parentId: null }]);
  });
});
