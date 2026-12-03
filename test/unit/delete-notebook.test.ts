import { describe, expect, it } from "vitest";
import { deleteQuestion, notesQuestion } from "../../src/tools/delete-notebook.js";

describe("deleteQuestion", () => {
  it("asks about the notebook by its full path", () => {
    expect(deleteQuestion("Backend / Kafka", 0)).toBe(
      `Delete notebook "Backend / Kafka"? It will be moved to Joplin's trash.`
    );
  });

  it("mentions sub-notebooks, singular and plural", () => {
    expect(deleteQuestion("Kafka", 1)).toMatch(/"Kafka" and its 1 sub-notebook\?/);
    expect(deleteQuestion("Kafka", 2)).toMatch(/"Kafka" and its 2 sub-notebooks\?/);
  });
});

describe("notesQuestion", () => {
  it("says how many notes there are", () => {
    expect(notesQuestion("Kafka", 3, 0)).toBe(
      `Notebook "Kafka" has 3 notes. Are you sure you want to delete it?`
    );
    expect(notesQuestion("Kafka", 1, 0)).toMatch(/has 1 note\./);
  });

  it("says the count includes sub-notebooks when there are any", () => {
    expect(notesQuestion("Kafka", 3, 1)).toMatch(/has 3 notes \(counting its sub-notebooks\)\./);
  });
});
