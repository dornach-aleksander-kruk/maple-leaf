import type { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { connectMapleLeaf, startJoplin, TEST_TOKEN, textOf, type ElicitAnswer } from "./helpers.js";

// The client here plays the user: when Maple Leaf asks a question, it
// records it and replies with the next answer queued by the test.

const YES: ElicitAnswer = { action: "accept", content: { confirm: true } };
const NO: ElicitAnswer = { action: "decline" };
const ACCEPT_UNTICKED: ElicitAnswer = { action: "accept", content: { confirm: false } };

let joplin: Awaited<ReturnType<typeof startJoplin>>;
let client: Client;
let answers: ElicitAnswer[] = [];
let questions: string[] = [];
let backendId: string;

beforeAll(async () => {
  joplin = await startJoplin();
  client = await connectMapleLeaf(
    { JOPLIN_PORT: String(joplin.port), JOPLIN_TOKEN: TEST_TOKEN },
    {
      onElicit: (message) => {
        questions.push(message);
        // An unexpected question gets a "no", so nothing is deleted by accident.
        return answers.shift() ?? NO;
      },
    }
  );
  backendId = await joplin.api.createFolder("Backend");
});

afterAll(async () => {
  await client?.close();
  await joplin?.container.stop();
});

beforeEach(() => {
  answers = [];
  questions = [];
});

/** Queues the "user's" answers and calls delete_tag. */
const deleteTag = (tag: string, ...userAnswers: ElicitAnswer[]) => {
  answers = userAnswers;
  return client.callTool({ name: "delete_tag", arguments: { tag } });
};

type Result = { deleted: boolean; tag: { id: string; title: string } };
const resultOf = (r: Awaited<ReturnType<typeof deleteTag>>) => r.structuredContent as Result;

it("offers delete_tag as a destructive tool", async () => {
  const { tools } = await client.listTools();
  const tool = tools.find((t) => t.name === "delete_tag");

  expect(tool).toBeDefined();
  expect(tool?.annotations?.destructiveHint).toBe(true);
  expect(tool?.inputSchema.required).toEqual(["tag"]);
});

describe("an unused tag", () => {
  it("asks once, then deletes it, finding it whatever the case", async () => {
    const tagId = await joplin.api.createTag("kafak");
    const result = await deleteTag("Kafak", YES);

    expect(questions).toEqual([
      'Delete tag "kafak" for good? No note uses it (notes in the trash that have it would ' +
        "come back without it). Joplin has no trash for tags, so it can't be restored, only " +
        "created again.",
    ]);
    expect(result.isError).toBeFalsy();
    expect(resultOf(result)).toEqual({ deleted: true, tag: { id: tagId, title: "kafak" } });
    expect(textOf(result)).toBe('Deleted tag "kafak" for good. tag_note can create it again if needed.');
    expect(await joplin.api.tagTitles()).not.toContain("kafak");
  });

  it.each([
    ["declines", "keep-declined", NO],
    ["accepts without ticking the box", "keep-unticked", ACCEPT_UNTICKED],
  ])("keeps the tag when the user %s", async (_, name, answer) => {
    // A different tag each time: Joplin refuses two tags with the same name.
    await joplin.api.createTag(name);
    const result = await deleteTag(name, answer);

    expect(result.isError).toBeFalsy();
    expect(resultOf(result).deleted).toBe(false);
    expect(textOf(result)).toBe(`The user didn't confirm, so tag "${name}" was not deleted.`);
    expect(await joplin.api.tagTitles()).toContain(name);
  });

  it("counts a tag only notes in the trash have as unused", async () => {
    const tagId = await joplin.api.createTag("archived");
    const noteId = await joplin.api.createNote("Old", backendId);
    await joplin.api.tagNote(tagId, noteId);
    await joplin.api.trashNote(noteId);

    const result = await deleteTag("archived", YES);

    expect(questions[0]).toMatch(/notes in the trash that have it would come back without it/);
    expect(resultOf(result).deleted).toBe(true);
  });
});

describe("a tag in use", () => {
  it("refuses without asking, and leaves the tag on its notes", async () => {
    const tagId = await joplin.api.createTag("kafka");
    const noteId = await joplin.api.createNote("Topics", backendId);
    await joplin.api.tagNote(tagId, noteId);

    const result = await deleteTag("kafka", YES);

    expect(questions).toEqual([]);
    expect(result.isError).toBe(true);
    expect(textOf(result)).toMatch(/^Tag "kafka" is on 1 note, so Maple Leaf won't delete it/);
    expect(await joplin.api.noteTags(noteId)).toEqual(["kafka"]);
  });
});

describe("when something is wrong", () => {
  it("reports a tag that doesn't exist, without asking", async () => {
    const result = await deleteTag("nope", YES);

    expect(questions).toEqual([]);
    expect(result.isError).toBe(true);
    expect(textOf(result)).toBe('No tag called "nope". Call list_tags to see the tags there are.');
  });

  it("refuses when the app can't show confirmation prompts", async () => {
    await joplin.api.createTag("noprompt");
    const plainClient = await connectMapleLeaf({ JOPLIN_PORT: String(joplin.port), JOPLIN_TOKEN: TEST_TOKEN });
    try {
      const result = await plainClient.callTool({ name: "delete_tag", arguments: { tag: "noprompt" } });

      expect(result.isError).toBe(true);
      expect(textOf(result)).toMatch(/can't show confirmation prompts/);
      expect(await joplin.api.tagTitles()).toContain("noprompt");
    } finally {
      await plainClient.close();
    }
  });
});
