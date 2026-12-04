import type { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { connectMapleLeaf, startJoplin, TEST_TOKEN, textOf } from "./helpers.js";

let joplin: Awaited<ReturnType<typeof startJoplin>>;
let client: Client;
let dornachId: string;

beforeAll(async () => {
  joplin = await startJoplin();
  client = await connectMapleLeaf({ JOPLIN_PORT: String(joplin.port), JOPLIN_TOKEN: TEST_TOKEN });
  dornachId = await joplin.api.createFolder("Dornach", await joplin.api.createFolder("Work"));
});

afterAll(async () => {
  await client?.close();
  await joplin?.container.stop();
});

const getNote = (noteId: string) => client.callTool({ name: "get_note", arguments: { noteId } });

type Result = {
  note: { id: string; title: string; notebookId: string; notebookPath: string; updatedTime: string };
  body: string;
};
const resultOf = (r: Awaited<ReturnType<typeof getNote>>) => r.structuredContent as Result;

it("offers get_note as a read-only tool", async () => {
  const { tools } = await client.listTools();
  const tool = tools.find((t) => t.name === "get_note");

  expect(tool).toBeDefined();
  expect(tool?.annotations?.readOnlyHint).toBe(true);
  expect(tool?.inputSchema.required).toEqual(["noteId"]);
});

describe("reading", () => {
  it("returns the whole body, longer than any search excerpt, exactly as saved", async () => {
    const items = Array.from({ length: 30 }, (_, i) => `- [ ] task number ${i + 1}`);
    const body = `# Morning routine\n\n${items.join("\n")}\n\n\`\`\`sh\naws sso login\n\`\`\`\n`;
    const id = await joplin.api.createNote("TODO List", dornachId, body);

    const result = await getNote(id);

    expect(result.isError).toBeFalsy();
    expect(resultOf(result)).toEqual({
      note: {
        id,
        title: "TODO List",
        notebookId: dornachId,
        notebookPath: "Work / Dornach",
        updatedTime: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T/),
      },
      body,
    });
    expect(textOf(result)).toMatch(
      new RegExp(`^# TODO List\\nNotebook: Work / Dornach \\| updated \\d{4}-\\d{2}-\\d{2} \\| id: ${id}\\n\\n`)
    );
    expect(textOf(result).endsWith(body)).toBe(true);
    expect(textOf(result)).toContain("- [ ] task number 30");
  });

  it("says when a note is empty", async () => {
    const id = await joplin.api.createNote("Blank", dornachId);

    const result = await getNote(id);

    expect(result.isError).toBeFalsy();
    expect(resultOf(result).body).toBe("");
    expect(textOf(result)).toMatch(/\(This note is empty\.\)$/);
  });
});

describe("when something is wrong", () => {
  it("rejects a note id that doesn't exist", async () => {
    const result = await getNote("does-not-exist");

    expect(result.isError).toBe(true);
    expect(textOf(result)).toMatch(/No note with id does-not-exist/);
  });

  it("rejects a note that's in the trash", async () => {
    const id = await joplin.api.createNote("Thrown away", dornachId, "secret stuff");
    await joplin.api.trashNote(id);

    const result = await getNote(id);

    expect(result.isError).toBe(true);
    expect(textOf(result)).toMatch(/No note with id/);
  });

  it("reports Joplin not running as an error", async () => {
    const offlineClient = await connectMapleLeaf({ JOPLIN_PORT: "1", JOPLIN_TOKEN: TEST_TOKEN });
    try {
      const result = await offlineClient.callTool({ name: "get_note", arguments: { noteId: "x" } });

      expect(result.isError).toBe(true);
      expect(textOf(result)).toMatch(/Can't reach Joplin/);
    } finally {
      await offlineClient.close();
    }
  });
});
