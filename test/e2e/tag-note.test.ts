import type { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { connectMapleLeaf, startJoplin, TEST_TOKEN, textOf } from "./helpers.js";

let joplin: Awaited<ReturnType<typeof startJoplin>>;
let client: Client;
let backendId: string;

type Result = {
  noteId: string;
  noteTitle: string;
  added: string[];
  created: string[];
  alreadyThere: string[];
  tags: string[];
};

const tagNote = (noteId: string, tags: string[]) =>
  client.callTool({ name: "tag_note", arguments: { noteId, tags } });
const resultOf = (r: Awaited<ReturnType<typeof tagNote>>) => r.structuredContent as Result;

beforeAll(async () => {
  joplin = await startJoplin();
  client = await connectMapleLeaf({ JOPLIN_PORT: String(joplin.port), JOPLIN_TOKEN: TEST_TOKEN });
  backendId = await joplin.api.createFolder("Backend");
  await joplin.api.createTag("kafka");
});

afterAll(async () => {
  await client?.close();
  await joplin?.container.stop();
});

let noteId: string;
beforeEach(async () => {
  noteId = await joplin.api.createNote("Topics", backendId, "Partitions and offsets.");
});

it("offers tag_note as a non-destructive, idempotent write tool", async () => {
  const { tools } = await client.listTools();
  const tool = tools.find((t) => t.name === "tag_note");

  expect(tool).toBeDefined();
  expect(tool?.annotations?.readOnlyHint).toBe(false);
  expect(tool?.annotations?.destructiveHint).toBe(false);
  expect(tool?.annotations?.idempotentHint).toBe(true);
  expect(tool?.inputSchema.required?.sort()).toEqual(["noteId", "tags"]);
});

describe("tagging", () => {
  it("puts an existing tag on the note, matching it whatever the case", async () => {
    const result = await tagNote(noteId, ["Kafka"]);

    expect(result.isError).toBeFalsy();
    expect(resultOf(result)).toEqual({
      noteId,
      noteTitle: "Topics",
      added: ["kafka"],
      created: [],
      alreadyThere: [],
      tags: ["kafka"],
    });
    expect(await joplin.api.noteTags(noteId)).toEqual(["kafka"]);
    expect((await joplin.api.tagTitles()).filter((t) => t === "kafka")).toHaveLength(1);
  });

  it("creates a tag that doesn't exist yet and says it's new", async () => {
    const result = await tagNote(noteId, ["kafka", "Streaming"]);

    expect(resultOf(result)).toMatchObject({ added: ["kafka", "streaming"], created: ["streaming"] });
    expect(textOf(result)).toBe(
      'Tagged note "Topics" with "kafka", "streaming" (new tag: "streaming").\n' +
        'Its tags now: "kafka", "streaming".'
    );
    expect(await joplin.api.noteTags(noteId)).toEqual(["kafka", "streaming"]);
  });

  it("changes nothing for a tag the note already has", async () => {
    await tagNote(noteId, ["kafka"]);
    const result = await tagNote(noteId, ["kafka"]);

    expect(result.isError).toBeFalsy();
    expect(resultOf(result)).toMatchObject({ added: [], alreadyThere: ["kafka"], tags: ["kafka"] });
    expect(textOf(result)).toBe('Note "Topics" already had "kafka".\nIts tags now: "kafka".');
  });

  it("tags a to-do too", async () => {
    const todoId = await joplin.api.createTodo("Upgrade broker", backendId);
    const result = await tagNote(todoId, ["kafka"]);

    expect(result.isError).toBeFalsy();
    expect(await joplin.api.noteTags(todoId)).toEqual(["kafka"]);
  });

  it("leaves the note's content as it was", async () => {
    await tagNote(noteId, ["kafka"]);
    const stored = await joplin.api.getNote(noteId);

    expect(stored).toMatchObject({ title: "Topics", body: "Partitions and offsets.", parent_id: backendId });
  });
});

describe("when something is wrong", () => {
  it("reports a note that doesn't exist", async () => {
    const result = await tagNote("0".repeat(32), ["kafka"]);

    expect(result.isError).toBe(true);
    expect(textOf(result)).toMatch(/No note with id 0+\. Call search_notes/);
  });

  it("refuses to tag a note in the trash, and creates no tag", async () => {
    await joplin.api.trashNote(noteId);
    const result = await tagNote(noteId, ["ghost"]);

    expect(result.isError).toBe(true);
    expect(await joplin.api.tagTitles()).not.toContain("ghost");
  });

  it("rejects an empty list of tags", async () => {
    const result = await tagNote(noteId, []);

    expect(result.isError).toBe(true);
  });

  it("reports Joplin not running as an error", async () => {
    const offlineClient = await connectMapleLeaf({ JOPLIN_PORT: "1", JOPLIN_TOKEN: TEST_TOKEN });
    try {
      const result = await offlineClient.callTool({
        name: "tag_note",
        arguments: { noteId, tags: ["kafka"] },
      });

      expect(result.isError).toBe(true);
      expect(textOf(result)).toMatch(/Can't reach Joplin/);
    } finally {
      await offlineClient.close();
    }
  });
});
