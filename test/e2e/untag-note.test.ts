import type { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { connectMapleLeaf, startJoplin, TEST_TOKEN, textOf } from "./helpers.js";

let joplin: Awaited<ReturnType<typeof startJoplin>>;
let client: Client;
let backendId: string;
let kafkaId: string;
let draftId: string;

type Result = { noteId: string; noteTitle: string; removed: string[]; notOnNote: string[]; tags: string[] };

const untagNote = (noteId: string, tags: string[]) =>
  client.callTool({ name: "untag_note", arguments: { noteId, tags } });
const resultOf = (r: Awaited<ReturnType<typeof untagNote>>) => r.structuredContent as Result;

beforeAll(async () => {
  joplin = await startJoplin();
  client = await connectMapleLeaf({ JOPLIN_PORT: String(joplin.port), JOPLIN_TOKEN: TEST_TOKEN });
  backendId = await joplin.api.createFolder("Backend");
  kafkaId = await joplin.api.createTag("kafka");
  draftId = await joplin.api.createTag("draft");
});

afterAll(async () => {
  await client?.close();
  await joplin?.container.stop();
});

let noteId: string;
beforeEach(async () => {
  noteId = await joplin.api.createNote("Topics", backendId, "Partitions and offsets.");
  await joplin.api.tagNote(kafkaId, noteId);
  await joplin.api.tagNote(draftId, noteId);
});

it("offers untag_note as a non-destructive, idempotent write tool", async () => {
  const { tools } = await client.listTools();
  const tool = tools.find((t) => t.name === "untag_note");

  expect(tool).toBeDefined();
  expect(tool?.annotations?.readOnlyHint).toBe(false);
  expect(tool?.annotations?.destructiveHint).toBe(false);
  expect(tool?.annotations?.idempotentHint).toBe(true);
  expect(tool?.inputSchema.required?.sort()).toEqual(["noteId", "tags"]);
});

describe("untagging", () => {
  it("takes the tag off the note, whatever the case, and leaves the other tags", async () => {
    const result = await untagNote(noteId, ["Draft"]);

    expect(result.isError).toBeFalsy();
    expect(resultOf(result)).toEqual({
      noteId,
      noteTitle: "Topics",
      removed: ["draft"],
      notOnNote: [],
      tags: ["kafka"],
    });
    expect(textOf(result)).toBe('Removed "draft" from note "Topics".\nIts tags now: "kafka".');
    expect(await joplin.api.noteTags(noteId)).toEqual(["kafka"]);
  });

  it("keeps the tag itself and the note's content", async () => {
    await untagNote(noteId, ["draft"]);

    expect(await joplin.api.tagTitles()).toContain("draft");
    expect(await joplin.api.getNote(noteId)).toMatchObject({
      title: "Topics",
      body: "Partitions and offsets.",
      deleted_time: 0,
    });
  });

  it("only touches this note: others keep the tag", async () => {
    const otherId = await joplin.api.createNote("Consumers", backendId);
    await joplin.api.tagNote(kafkaId, otherId);

    await untagNote(noteId, ["kafka"]);

    expect(await joplin.api.noteTags(otherId)).toEqual(["kafka"]);
  });

  it("says which tags the note didn't have, and changes nothing for them", async () => {
    const result = await untagNote(noteId, ["redis"]);

    expect(result.isError).toBeFalsy();
    expect(resultOf(result)).toMatchObject({ removed: [], notOnNote: ["redis"], tags: ["draft", "kafka"] });
  });

  it("can take off several tags at once", async () => {
    const result = await untagNote(noteId, ["kafka", "draft"]);

    expect(resultOf(result).tags).toEqual([]);
    expect(textOf(result)).toMatch(/Its tags now: none\.$/);
  });
});

describe("when something is wrong", () => {
  it("reports a note that doesn't exist", async () => {
    const result = await untagNote("0".repeat(32), ["kafka"]);

    expect(result.isError).toBe(true);
    expect(textOf(result)).toMatch(/No note with id 0+\. Call search_notes/);
  });

  it("refuses a note in the trash", async () => {
    await joplin.api.trashNote(noteId);
    const result = await untagNote(noteId, ["kafka"]);

    expect(result.isError).toBe(true);
  });

  it("reports Joplin not running as an error", async () => {
    const offlineClient = await connectMapleLeaf({ JOPLIN_PORT: "1", JOPLIN_TOKEN: TEST_TOKEN });
    try {
      const result = await offlineClient.callTool({
        name: "untag_note",
        arguments: { noteId, tags: ["kafka"] },
      });

      expect(result.isError).toBe(true);
      expect(textOf(result)).toMatch(/Can't reach Joplin/);
    } finally {
      await offlineClient.close();
    }
  });
});
