import { describe, expect, it } from "vitest";
import { formatTree, toNotebooks } from "../../src/tools/list-notebooks.js";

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

describe("formatTree", () => {
  it("indents children under their parent and shows ids", () => {
    const tree = formatTree(
      toNotebooks([folder("b", "Backend"), folder("n", "Node.js", "b"), folder("l", "Linux")])
    );

    expect(tree).toBe(
      ["- Backend (id: b)", "  - Node.js (id: n)", "- Linux (id: l)"].join("\n")
    );
  });

  it("isn't fooled by a slash in a title", () => {
    const tree = formatTree(toNotebooks([folder("c", "CI / CD")]));
    expect(tree).toBe("- CI / CD (id: c)");
  });

  it("says so when there are no notebooks", () => {
    expect(formatTree([])).toBe("No notebooks yet.");
  });
});
