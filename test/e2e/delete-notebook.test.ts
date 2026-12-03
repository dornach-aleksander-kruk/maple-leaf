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
});

afterAll(async () => {
  await client?.close();
  await joplin?.container.stop();
});

beforeEach(() => {
  answers = [];
  questions = [];
});

/** Queues the "user's" answers and calls delete_notebook. */
const deleteNotebook = (notebookId: string, ...userAnswers: ElicitAnswer[]) => {
  answers = userAnswers;
  return client.callTool({ name: "delete_notebook", arguments: { notebookId } });
};

type Result = {
  deleted: boolean;
  notebook: { id: string; path: string };
  noteCount: number;
  subNotebookCount: number;
};
const resultOf = (r: Awaited<ReturnType<typeof deleteNotebook>>) => r.structuredContent as Result;

const exists = async (id: string) => (await joplin.api.listFolders()).some((f) => f.id === id);
const inTrash = async (id: string) =>
  !(await exists(id)) &&
  (await joplin.api.listFolders({ includeTrash: true })).some((f) => f.id === id);

it("offers delete_notebook as a destructive tool", async () => {
  const { tools } = await client.listTools();
  const tool = tools.find((t) => t.name === "delete_notebook");

  expect(tool).toBeDefined();
  expect(tool?.annotations?.destructiveHint).toBe(true);
  expect(tool?.inputSchema.required).toEqual(["notebookId"]);
});

describe("an empty notebook", () => {
  it("asks once, then moves it to the trash", async () => {
    const id = await joplin.api.createFolder("Empty");

    const result = await deleteNotebook(id, YES);

    expect(questions).toEqual([`Delete notebook "Empty"? It will be moved to Joplin's trash.`]);
    expect(result.isError).toBeFalsy();
    expect(textOf(result)).toBe(
      `Moved notebook "Empty" to Joplin's trash. It can be restored from there.`
    );
    expect(resultOf(result)).toMatchObject({ deleted: true, noteCount: 0, subNotebookCount: 0 });
    expect(await inTrash(id)).toBe(true);
  });

  it.each([
    ["declines", NO],
    ["cancels", CANCEL],
    ["accepts without ticking the box", ACCEPT_UNTICKED],
  ])("keeps it when the user %s", async (_, answer) => {
    const id = await joplin.api.createFolder("Keep me");

    const result = await deleteNotebook(id, answer);

    expect(questions).toHaveLength(1);
    expect(result.isError).toBeFalsy();
    expect(textOf(result)).toBe(
      `The user didn't confirm, so notebook "Keep me" was not deleted.`
    );
    expect(resultOf(result).deleted).toBe(false);
    expect(await exists(id)).toBe(true);
  });
});

describe("a notebook with notes", () => {
  let backendId: string;
  let kafkaId: string;
  let subId: string;

  beforeEach(async () => {
    backendId ??= await joplin.api.createFolder("Backend");
    kafkaId = await joplin.api.createFolder("Kafka", backendId);
    subId = await joplin.api.createFolder("Consumers", kafkaId);
    await joplin.api.createNote("Topics", kafkaId);
    await joplin.api.createNote("Partitions", kafkaId);
    await joplin.api.createNote("Consumer groups", subId);
  });

  it("asks a second time, counting notes in sub-notebooks", async () => {
    const result = await deleteNotebook(kafkaId, YES, YES);

    expect(questions).toEqual([
      `Delete notebook "Backend / Kafka" and its 1 sub-notebook? It will be moved to Joplin's trash.`,
      `Notebook "Backend / Kafka" has 3 notes (counting its sub-notebooks). Are you sure you want to delete it?`,
    ]);
    expect(textOf(result)).toBe(
      `Moved notebook "Backend / Kafka" with 3 notes and 1 sub-notebook to Joplin's trash. ` +
        `It can be restored from there.`
    );
    expect(resultOf(result)).toMatchObject({ deleted: true, noteCount: 3, subNotebookCount: 1 });
    expect(await inTrash(kafkaId)).toBe(true);
    expect(await inTrash(subId)).toBe(true);
    expect(await exists(backendId)).toBe(true); // the parent stays
  });

  it("keeps it when the user says yes, then no", async () => {
    const result = await deleteNotebook(kafkaId, YES, NO);

    expect(questions).toHaveLength(2);
    expect(resultOf(result).deleted).toBe(false);
    expect(await exists(kafkaId)).toBe(true);
    expect(await exists(subId)).toBe(true);
  });

  it("doesn't ask the second question when the user says no to the first", async () => {
    await deleteNotebook(kafkaId, NO);

    expect(questions).toHaveLength(1);
    expect(await exists(kafkaId)).toBe(true);
  });

  it("doesn't count notes that are already in the trash", async () => {
    const id = await joplin.api.createFolder("Half empty");
    await joplin.api.createNote("Kept", id);
    await joplin.api.trashNote(await joplin.api.createNote("Thrown away", id));

    await deleteNotebook(id, YES, NO);

    expect(questions[1]).toBe(
      `Notebook "Half empty" has 1 note. Are you sure you want to delete it?`
    );
  });
});

describe("when something is wrong", () => {
  it("rejects a notebook id that doesn't exist, without asking", async () => {
    const result = await deleteNotebook("does-not-exist", YES, YES);

    expect(result.isError).toBe(true);
    expect(textOf(result)).toMatch(/No notebook with id does-not-exist/);
    expect(questions).toEqual([]);
  });

  it("refuses to delete when the app can't ask the user", async () => {
    const id = await joplin.api.createFolder("Protected");
    const noPromptsClient = await connectMapleLeaf({
      JOPLIN_PORT: String(joplin.port),
      JOPLIN_TOKEN: TEST_TOKEN,
    });
    try {
      const result = await noPromptsClient.callTool({
        name: "delete_notebook",
        arguments: { notebookId: id },
      });

      expect(result.isError).toBe(true);
      expect(textOf(result)).toMatch(/can't show confirmation prompts/);
      expect(await exists(id)).toBe(true);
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
        name: "delete_notebook",
        arguments: { notebookId: "anything" },
      });

      expect(result.isError).toBe(true);
      expect(textOf(result)).toMatch(/Can't reach Joplin/);
      expect(offlineQuestions).toEqual([]);
    } finally {
      await offlineClient.close();
    }
  });
});
