import type { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { connectMapleLeaf, startJoplin, TEST_TOKEN, textOf } from "./helpers.js";

let joplin: Awaited<ReturnType<typeof startJoplin>>;
let client: Client;

type Tag = { id: string; title: string; noteCount: number };

const listTags = () => client.callTool({ name: "list_tags", arguments: {} });
const tagsOf = (result: Awaited<ReturnType<typeof listTags>>) =>
  (result.structuredContent as { tags: Tag[] }).tags;

beforeAll(async () => {
  joplin = await startJoplin();
  client = await connectMapleLeaf({ JOPLIN_PORT: String(joplin.port), JOPLIN_TOKEN: TEST_TOKEN });
});

afterAll(async () => {
  await client?.close();
  await joplin?.container.stop();
});

it("offers list_tags as a read-only tool with no required arguments", async () => {
  const { tools } = await client.listTools();
  const tool = tools.find((t) => t.name === "list_tags");

  expect(tool).toBeDefined();
  expect(tool?.annotations?.readOnlyHint).toBe(true);
  expect(tool?.inputSchema.required ?? []).toEqual([]);
});

// Runs first: a fresh Joplin has no tags.
it("says when there are no tags", async () => {
  const result = await listTags();

  expect(result.isError).toBeFalsy();
  expect(tagsOf(result)).toEqual([]);
  expect(textOf(result)).toBe("No tags yet.");
});

describe("with tags", () => {
  let kafkaId: string;
  let dockerId: string;
  let unusedId: string;

  beforeAll(async () => {
    const backendId = await joplin.api.createFolder("Backend");
    const topics = await joplin.api.createNote("Topics", backendId);
    const consumers = await joplin.api.createNote("Consumers", backendId);
    const renew = await joplin.api.createTodo("Upgrade broker", backendId);
    const compose = await joplin.api.createNote("Compose", backendId);
    const trashed = await joplin.api.createNote("Old Kafka notes", backendId);

    kafkaId = await joplin.api.createTag("kafka");
    dockerId = await joplin.api.createTag("docker");
    unusedId = await joplin.api.createTag("unused");

    for (const note of [topics, consumers, renew, trashed]) await joplin.api.tagNote(kafkaId, note);
    await joplin.api.tagNote(dockerId, compose);
    await joplin.api.tagNote(dockerId, topics);
    // A note in the trash keeps its tags, but to the user it's gone.
    await joplin.api.trashNote(trashed);
  });

  it("lists every tag A-Z with how many notes and to-dos it has, trash left out", async () => {
    const result = await listTags();

    expect(result.isError).toBeFalsy();
    expect(tagsOf(result)).toEqual([
      { id: dockerId, title: "docker", noteCount: 2 },
      { id: kafkaId, title: "kafka", noteCount: 3 },
      { id: unusedId, title: "unused", noteCount: 0 },
    ]);
  });

  it("describes the tags in text, and points to search_notes", async () => {
    const text = textOf(await listTags());

    expect(text).toBe(
      "3 tags, A-Z:\n" +
        `- docker (id: ${dockerId}): 2 notes\n` +
        `- kafka (id: ${kafkaId}): 3 notes\n` +
        `- unused (id: ${unusedId}): 0 notes\n` +
        'To find the notes with a tag, call search_notes with "tag:<name>".'
    );
  });
});

describe("when something is wrong", () => {
  it("reports Joplin not running as an error", async () => {
    const offlineClient = await connectMapleLeaf({ JOPLIN_PORT: "1", JOPLIN_TOKEN: TEST_TOKEN });
    try {
      const result = await offlineClient.callTool({ name: "list_tags", arguments: {} });

      expect(result.isError).toBe(true);
      expect(textOf(result)).toMatch(/Can't reach Joplin/);
    } finally {
      await offlineClient.close();
    }
  });
});
