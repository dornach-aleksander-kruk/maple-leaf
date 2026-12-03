import { describe, expect, it } from "vitest";
import { toNotebooks } from "../../src/notebook-tree.js";
import { formatTree } from "../../src/tools/list-notebooks.js";

const folder = (id: string, title: string, parent_id = "") => ({ id, title, parent_id });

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
