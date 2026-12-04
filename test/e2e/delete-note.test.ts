import type { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { connectMapleLeaf, startJoplin, TEST_TOKEN, textOf, type ElicitAnswer } from "./helpers.js";

// The client here plays the user: when Maple Leaf asks a question, it
// records it and replies with the next answer queued by the test.

const YES: ElicitAnswer = { action: "accept", content: { confirm: true } };
const NO: ElicitAnswer = { action: "decline" };
const CANCEL: ElicitAnswer = { action: "cancel" };
const ACCEPT_UNTICKED: ElicitAnswer = { action: "accept", content: { confirm: false } };

let joplin: Awaited<ReturnType<typeof startJoplin>>;
let client: Client;
let answers: ElicitAnswer[] = [];
let questions: string[] = [];
let kafkaId: string;

beforeAll(async () => {
  joplin = await startJoplin();
  client = await connectMapleLeaf(
    { JOPLIN_PORT: String(joplin.port), JOPLIN_TOKEN: TEST_TOKEN },
    {
      onElicit: (message) => {
        questions.push(message);
        // A question the test didn't expect gets a "no", so nothing is deleted
        // by accident, and the questions assertion shows what was asked.
        return answers.shift() ?? NO;
      },
    }
  );
  kafkaId = await joplin.api.createFolder("Kafka", await joplin.api.createFolder("Backend"));
});

afterAll(async () => {
  await client?.close();
  await joplin?.container.stop();
});

let noteId: string;
beforeEach(async () => {
  answers = [];
  questions = [];
  noteId = await joplin.api.createNote("Topics", kafkaId, "Partitions and offsets.");
});

/** Queues the "user's" answers and calls delete_note. */
const deleteNote = (id: string, ...userAnswers: ElicitAnswer[]) => {
  answers = userAnswers;
  return client.callTool({ name: "delete_note", arguments: { noteId: id } });
};

type Result = { deleted: boolean; note: { id: string; title: string; notebookPath: string } };
const resultOf = (r: Awaited<ReturnType<typeof deleteNote>>) => r.structuredContent as Result;

const inTrash = async (id: string) => (await joplin.api.getNote(id)).deleted_time > 0;

it("offers delete_note as a destructive tool", async () => {
  const { tools } = await client.listTools();
  const tool = tools.find((t) => t.name === "delete_note");

  expect(tool).toBeDefined();
  expect(tool?.annotations?.destructiveHint).toBe(true);
  expect(tool?.inputSchema.required).toEqual(["noteId"]);
});

describe("confirming", () => {
  it("asks once, then moves the note to the trash", async () => {
    const result = await deleteNote(noteId, YES);

    expect(questions).toEqual([
      `Delete note "Topics" from "Backend / Kafka"? It will be moved to Joplin's trash.`,
    ]);
    expect(result.isError).toBeFalsy();
    expect(textOf(result)).toBe(
      `Moved note "Topics" from "Backend / Kafka" to Joplin's trash. It can be restored from there.`
    );
    expect(resultOf(result)).toMatchObject({
      deleted: true,
      note: { id: noteId, title: "Topics", notebookPath: "Backend / Kafka" },
    });
    // In the trash, not gone for good: Joplin still has it, body included.
    expect(await joplin.api.getNote(noteId)).toMatchObject({ body: "Partitions and offsets." });
    expect(await inTrash(noteId)).toBe(true);
  });

  it.each([
    ["declines", NO],
    ["cancels", CANCEL],
    ["accepts without ticking the box", ACCEPT_UNTICKED],
  ])("keeps the note when the user %s", async (_, answer) => {
    const result = await deleteNote(noteId, answer);

    expect(questions).toHaveLength(1);
    expect(result.isError).toBeFalsy();
    expect(textOf(result)).toBe(
      `The user didn't confirm, so note "Topics" from "Backend / Kafka" was not deleted.`
    );
    expect(resultOf(result).deleted).toBe(false);
    expect(await inTrash(noteId)).toBe(false);
  });
});

describe("when something is wrong", () => {
  it("rejects a note id that doesn't exist, without asking", async () => {
    const result = await deleteNote("does-not-exist", YES);

    expect(result.isError).toBe(true);
    expect(textOf(result)).toMatch(/No note with id does-not-exist/);
    expect(questions).toEqual([]);
  });

  it("rejects a note that's already in the trash, without asking", async () => {
    await joplin.api.trashNote(noteId);

    const result = await deleteNote(noteId, YES);

    expect(result.isError).toBe(true);
    expect(textOf(result)).toMatch(/No note with id/);
    expect(questions).toEqual([]);
  });

  it("refuses to delete when the app can't ask the user", async () => {
    const noPromptsClient = await connectMapleLeaf({
      JOPLIN_PORT: String(joplin.port),
      JOPLIN_TOKEN: TEST_TOKEN,
    });
    try {
      const result = await noPromptsClient.callTool({
        name: "delete_note",
        arguments: { noteId },
      });

      expect(result.isError).toBe(true);
      expect(textOf(result)).toMatch(/can't show confirmation prompts/);
      expect(await inTrash(noteId)).toBe(false);
    } finally {
      await noPromptsClient.close();
    }
  });

  it("reports Joplin not running as an error, without asking", async () => {
    const offlineQuestions: string[] = [];
    const offlineClient = await connectMapleLeaf(
      { JOPLIN_PORT: "1", JOPLIN_TOKEN: TEST_TOKEN },
      { onElicit: (message) => (offlineQuestions.push(message), YES) }
    );
    try {
      const result = await offlineClient.callTool({
        name: "delete_note",
        arguments: { noteId: "anything" },
      });

      expect(result.isError).toBe(true);
      expect(textOf(result)).toMatch(/Can't reach Joplin/);
      expect(offlineQuestions).toEqual([]);
    } finally {
      await offlineClient.close();
    }
  });
});
