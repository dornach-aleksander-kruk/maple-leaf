import { describe, expect, it } from "vitest";
import { createNotebookInputSchema } from "../../src/schemas/create-notebook-input.js";
import { findSibling } from "../../src/tools/create-notebook.js";

const folder = (id: string, title: string, parent_id = "") => ({ id, title, parent_id });

const folders = [
  folder("b", "Backend"),
  folder("k", "Kafka", "b"),
  folder("l", "Linux"),
];

describe("findSibling", () => {
  it("finds a top-level notebook with the same title", () => {
    expect(findSibling(folders, "Backend")?.id).toBe("b");
  });

  it("ignores case and surrounding spaces", () => {
    expect(findSibling(folders, "  backend ")?.id).toBe("b");
  });

  it("only looks under the given parent", () => {
    expect(findSibling(folders, "Kafka", "b")?.id).toBe("k");
    expect(findSibling(folders, "Kafka")).toBeUndefined(); // not at the top level
    expect(findSibling(folders, "Kafka", "l")).toBeUndefined(); // not under Linux
  });

  it("treats titles with different accents as different notebooks", () => {
    expect(findSibling([folder("n", "Notatki")], "Notątki")).toBeUndefined();
  });
});

describe("createNotebookInputSchema", () => {
  it("trims the title", () => {
    expect(createNotebookInputSchema.parse({ title: "  Kafka " })).toEqual({ title: "Kafka" });
  });

  it("rejects an empty or blank title", () => {
    expect(createNotebookInputSchema.safeParse({ title: "" }).success).toBe(false);
    expect(createNotebookInputSchema.safeParse({ title: "   " }).success).toBe(false);
  });

  it("makes parentId optional", () => {
    expect(createNotebookInputSchema.safeParse({ title: "AI" }).success).toBe(true);
    expect(createNotebookInputSchema.parse({ title: "Kafka", parentId: "b" })).toEqual({
      title: "Kafka",
      parentId: "b",
    });
  });
});
