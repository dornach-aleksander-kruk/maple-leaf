import type { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { connectMapleLeaf, startJoplin, TEST_TOKEN, textOf } from "./helpers.js";

let joplin: Awaited<ReturnType<typeof startJoplin>>;
let client: Client;
let backendId: string;
let kafkaId: string;

beforeAll(async () => {
  joplin = await startJoplin();
  client = await connectMapleLeaf({ JOPLIN_PORT: String(joplin.port), JOPLIN_TOKEN: TEST_TOKEN });
  backendId = await joplin.api.createFolder("Backend");
  kafkaId = await joplin.api.createFolder("Kafka", backendId);
});

afterAll(async () => {
  await client?.close();
  await joplin?.container.stop();
});

const createNote = (args: { title: string; body?: string; notebookId: string }) =>
  client.callTool({ name: "create_note", arguments: args });

type CreatedNote = { id: string; title: string; notebookId: string; notebookPath: string };
const noteOf = (result: Awaited<ReturnType<typeof createNote>>) =>
  (result.structuredContent as { note: CreatedNote }).note;

it("offers create_note as a non-destructive write tool", async () => {
  const { tools } = await client.listTools();
  const tool = tools.find((t) => t.name === "create_note");

  expect(tool).toBeDefined();
  expect(tool?.annotations?.readOnlyHint).toBe(false);
  expect(tool?.annotations?.destructiveHint).toBe(false);
  expect(tool?.inputSchema.required?.sort()).toEqual(["notebookId", "title"]);
});

describe("creating", () => {
  it("saves the note with its Markdown body in the notebook", async () => {
    const body = "# Consumer groups\n\nEach partition goes to **one** consumer in a group.\n";

    const result = await createNote({ title: "Consumer groups", body, notebookId: kafkaId });
    const note = noteOf(result);

    expect(result.isError).toBeFalsy();
    expect(note).toMatchObject({
      title: "Consumer groups",
      notebookId: kafkaId,
      notebookPath: "Backend / Kafka",
    });
    expect(textOf(result)).toBe(
      `Created note "Consumer groups" in "Backend / Kafka" (id: ${note.id}).`
    );
    expect(await joplin.api.getNote(note.id)).toMatchObject({
      title: "Consumer groups",
      body,
      parent_id: kafkaId,
      deleted_time: 0,
    });
  });

  it("creates an empty note when there's no body", async () => {
    const result = await createNote({ title: "  To do  ", notebookId: backendId });

    expect(result.isError).toBeFalsy();
    expect(await joplin.api.getNote(noteOf(result).id)).toMatchObject({ title: "To do", body: "" });
  });

  it("allows the same title in a different notebook", async () => {
    const result = await createNote({ title: "Consumer groups", notebookId: backendId });

    expect(result.isError).toBeFalsy();
    expect(noteOf(result).notebookPath).toBe("Backend");
  });

  it("refuses a second note with the same title in the same notebook", async () => {
    const before = await joplin.api.noteTitles(kafkaId);

    const result = await createNote({ title: "consumer GROUPS ", notebookId: kafkaId });

    expect(result.isError).toBe(true);
    expect(textOf(result)).toMatch(
      /^Note "Consumer groups" already exists in "Backend \/ Kafka" \(id: \w+\)\./
    );
    expect(await joplin.api.noteTitles(kafkaId)).toEqual(before);
  });

  it("allows a title that's only used by a note in the trash", async () => {
    await joplin.api.trashNote(await joplin.api.createNote("Retention", kafkaId));

    const result = await createNote({ title: "Retention", notebookId: kafkaId });

    expect(result.isError).toBeFalsy();
  });
});

describe("when something is wrong", () => {
  it("rejects a notebook id that doesn't exist", async () => {
    const result = await createNote({ title: "Orphan", notebookId: "does-not-exist" });

    expect(result.isError).toBe(true);
    expect(textOf(result)).toMatch(/No notebook with id does-not-exist/);
  });

  it("rejects a notebook that's in the trash", async () => {
    const trashedId = await joplin.api.createFolder("Old stuff");
    await joplin.api.trashFolder(trashedId);

    const result = await createNote({ title: "Inside trash", notebookId: trashedId });

    expect(result.isError).toBe(true);
    expect(textOf(result)).toMatch(/No notebook with id/);
  });

  it("rejects a blank title before touching Joplin", async () => {
    const result = await createNote({ title: "   ", notebookId: kafkaId });

    expect(result.isError).toBe(true);
    expect(textOf(result)).toMatch(/Title can't be empty/);
  });

  it("reports Joplin not running as an error", async () => {
    const offlineClient = await connectMapleLeaf({ JOPLIN_PORT: "1", JOPLIN_TOKEN: TEST_TOKEN });
    try {
      const result = await offlineClient.callTool({
        name: "create_note",
        arguments: { title: "Anything", notebookId: "x" },
      });

      expect(result.isError).toBe(true);
      expect(textOf(result)).toMatch(/Can't reach Joplin/);
    } finally {
      await offlineClient.close();
    }
  });
});
