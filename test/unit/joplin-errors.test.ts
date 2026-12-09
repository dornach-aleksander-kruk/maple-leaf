import { describe, expect, it } from "vitest";
import { parseBody, parseTimeout } from "../../src/joplin-errors.js";

describe("parseBody", () => {
  it("treats an empty body as empty (DELETE answers with nothing)", () => {
    expect(parseBody("")).toEqual({ kind: "empty" });
  });

  it("parses Joplin's JSON", () => {
    expect(parseBody('{"items":[],"has_more":false}')).toEqual({
      kind: "json",
      value: { items: [], has_more: false },
    });
  });

  it("keeps only the message from a Joplin error, without the stack trace", () => {
    // What Joplin really sends for a missing note.
    const body = JSON.stringify({
      error: "Not Found: \n\nError: Not Found\n    at getOneModel (/usr/local/lib/...)",
    });

    expect(parseBody(body)).toEqual({ kind: "joplin-error", message: "Not Found" });
  });

  it("spots an HTML page from some other program", () => {
    expect(parseBody("<!DOCTYPE html><html><body>Hello</body></html>")).toEqual({
      kind: "not-joplin",
    });
  });

  it("spots plain text from some other program", () => {
    expect(parseBody("Not Found")).toEqual({ kind: "not-joplin" });
  });

  it("doesn't mistake JSON with a non-text error field for a Joplin error", () => {
    expect(parseBody('{"error":{"code":1}}')).toEqual({
      kind: "json",
      value: { error: { code: 1 } },
    });
  });
});

describe("parseTimeout", () => {
  it("reads a whole number of milliseconds", () => {
    expect(parseTimeout("30000")).toBe(30_000);
    expect(parseTimeout(" 500 ")).toBe(500);
  });

  it("is undefined when the variable isn't set", () => {
    expect(parseTimeout(undefined)).toBeUndefined();
  });

  it("rejects values that aren't a positive whole number", () => {
    for (const value of ["", "0", "-5", "1.5", "10s", "abc"]) {
      expect(parseTimeout(value), value).toBeUndefined();
    }
  });
});
