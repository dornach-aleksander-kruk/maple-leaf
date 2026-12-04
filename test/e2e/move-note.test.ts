import type { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { connectMapleLeaf, startJoplin, TEST_TOKEN, textOf } from "./helpers.js";

let joplin: Awaited<ReturnType<typeof startJoplin>>;
let client: Client;
let inboxId: string;
let backendId: string;
let kafkaId: string;

beforeAll(async () => {
  joplin = await startJoplin();
  client = await connectMapleLeaf({ JOPLIN_PORT: String(joplin.port), JOPLIN_TOKEN: TEST_TOKEN });
  inboxId = await joplin.api.createFolder("Inbox");
  backendId = await joplin.api.createFolder("Backend");
  kafkaId = await joplin.api.createFolder("Kafka", backendId);
});

afterAll(async () => {
  await client?.close();
  await joplin?.container.stop();
});

const moveNote = (noteId: string, notebookId: string) =>
  client.callTool({ name: "move_note", arguments: { noteId, notebookId } });

type Result = {
  moved: boolean;
  note: { id: string; title: string; notebookId: string; notebookPath: string };
  fromNotebookPath: string;
};
const resultOf = (r: Awaited<ReturnType<typeof moveNote>>) => r.structuredContent as Result;

const BODY = "Partitions, offsets and consumer groups.";
let noteId: string;
beforeEach(async () => {
  noteId = await joplin.api.createNote("Topics", inboxId, BODY);
});

it("offers move_note as a non-destructive, idempotent write tool", async () => {
  const { tools } = await client.listTools();
  const tool = tools.find((t) => t.name === "move_note");

  expect(tool).toBeDefined();
  expect(tool?.annotations?.readOnlyHint).toBe(false);
  expect(tool?.annotations?.destructiveHint).toBe(false);
  expect(tool?.annotations?.idempotentHint).toBe(true);
  expect(tool?.inputSchema.required?.sort()).toEqual(["noteId", "notebookId"]);
});

describe("moving", () => {
  it("moves the note to another notebook and keeps its content", async () => {
    const result = await moveNote(noteId, kafkaId);

    expect(result.isError).toBeFalsy();
    expect(textOf(result)).toBe(`Moved note "Topics" from "Inbox" to "Backend / Kafka".`);
    expect(resultOf(result)).toMatchObject({
      moved: true,
      note: { id: noteId, title: "Topics", notebookId: kafkaId, notebookPath: "Backend / Kafka" },
      fromNotebookPath: "Inbox",
    });
    expect(await joplin.api.getNote(noteId)).toMatchObject({
      title: "Topics",
      body: BODY,
      parent_id: kafkaId,
    });
  });

  it("does nothing when the note is already there", async () => {
    const result = await moveNote(noteId, inboxId);

    expect(result.isError).toBeFalsy();
    expect(textOf(result)).toBe(`Note "Topics" is already in "Inbox", nothing to move.`);
    expect(resultOf(result).moved).toBe(false);
    expect((await joplin.api.getNote(noteId)).parent_id).toBe(inboxId);
  });
});

describe("when something is wrong", () => {
  it("rejects a note id that doesn't exist", async () => {
    const result = await moveNote("does-not-exist", kafkaId);

    expect(result.isError).toBe(true);
    expect(textOf(result)).toMatch(/No note with id does-not-exist/);
  });

  it("rejects a note that's in the trash", async () => {
    await joplin.api.trashNote(noteId);

    const result = await moveNote(noteId, kafkaId);

    expect(result.isError).toBe(true);
    expect(textOf(result)).toMatch(/No note with id/);
    expect((await joplin.api.getNote(noteId)).parent_id).toBe(inboxId);
  });

  it("rejects a notebook id that doesn't exist, leaving the note where it was", async () => {
    // Joplin itself would accept this and hide the note in a notebook that
    // doesn't exist.
    const result = await moveNote(noteId, "does-not-exist");

    expect(result.isError).toBe(true);
    expect(textOf(result)).toMatch(/No notebook with id does-not-exist/);
    expect((await joplin.api.getNote(noteId)).parent_id).toBe(inboxId);
  });

  it("rejects a notebook that's in the trash", async () => {
    const trashedId = await joplin.api.createFolder("Old stuff");
    await joplin.api.trashFolder(trashedId);

    const result = await moveNote(noteId, trashedId);

    expect(result.isError).toBe(true);
    expect((await joplin.api.getNote(noteId)).parent_id).toBe(inboxId);
  });

  it("reports Joplin not running as an error", async () => {
    const offlineClient = await connectMapleLeaf({ JOPLIN_PORT: "1", JOPLIN_TOKEN: TEST_TOKEN });
    try {
      const result = await offlineClient.callTool({
        name: "move_note",
        arguments: { noteId: "x", notebookId: "y" },
      });

      expect(result.isError).toBe(true);
      expect(textOf(result)).toMatch(/Can't reach Joplin/);
    } finally {
      await offlineClient.close();
    }
  });
});
