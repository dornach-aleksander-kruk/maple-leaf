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
let opsId: string;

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
  opsId = await joplin.api.createFolder("Ops", await joplin.api.createFolder("Work"));
});

afterAll(async () => {
  await client?.close();
  await joplin?.container.stop();
});

let todoId: string;
beforeEach(async () => {
  answers = [];
  questions = [];
  todoId = await joplin.api.createTodo("Renew cert", opsId);
});

/** Queues the "user's" answers and calls delete_todo. */
const deleteTodo = (id: string, ...userAnswers: ElicitAnswer[]) => {
  answers = userAnswers;
  return client.callTool({ name: "delete_todo", arguments: { todoId: id } });
};

type Result = { deleted: boolean; todo: { id: string; title: string; notebookPath: string } };
const resultOf = (r: Awaited<ReturnType<typeof deleteTodo>>) => r.structuredContent as Result;

const inTrash = async (id: string) => (await joplin.api.getNote(id)).deleted_time > 0;

it("offers delete_todo as a destructive tool", async () => {
  const { tools } = await client.listTools();
  const tool = tools.find((t) => t.name === "delete_todo");

  expect(tool).toBeDefined();
  expect(tool?.annotations?.destructiveHint).toBe(true);
  expect(tool?.inputSchema.required).toEqual(["todoId"]);
});

describe("confirming", () => {
  it("asks once, then moves the to-do to the trash", async () => {
    const result = await deleteTodo(todoId, YES);

    expect(questions).toEqual([
      `Delete open to-do "Renew cert" from "Work / Ops"? It will be moved to Joplin's trash.`,
    ]);
    expect(result.isError).toBeFalsy();
    expect(textOf(result)).toBe(
      `Moved to-do "Renew cert" from "Work / Ops" to Joplin's trash. It can be restored from there.`
    );
    expect(resultOf(result)).toMatchObject({
      deleted: true,
      todo: { id: todoId, title: "Renew cert", notebookPath: "Work / Ops" },
    });
    expect(await inTrash(todoId)).toBe(true);
  });

  it("says in the question when it's due and that it's done", async () => {
    const due = Date.UTC(2026, 11, 10, 8);
    const id = await joplin.api.createTodo("Pay rent", opsId, due);
    await joplin.api.completeTodo(id);

    await deleteTodo(id, NO);

    expect(questions).toHaveLength(1);
    expect(questions[0]).toMatch(/^Delete done to-do "Pay rent" from "Work \/ Ops", due \S+\?/);
    const dueInQuestion = questions[0].match(/due (\S+)\?/)![1];
    expect(new Date(dueInQuestion).getTime()).toBe(due);
  });

  it.each([
    ["declines", NO],
    ["cancels", CANCEL],
    ["accepts without ticking the box", ACCEPT_UNTICKED],
  ])("keeps the to-do when the user %s", async (_, answer) => {
    const result = await deleteTodo(todoId, answer);

    expect(questions).toHaveLength(1);
    expect(result.isError).toBeFalsy();
    expect(textOf(result)).toBe(
      `The user didn't confirm, so to-do "Renew cert" from "Work / Ops" was not deleted.`
    );
    expect(resultOf(result).deleted).toBe(false);
    expect(await inTrash(todoId)).toBe(false);
  });
});

describe("when something is wrong", () => {
  it("refuses a plain note, without asking", async () => {
    const noteId = await joplin.api.createNote("Kafka notes", opsId);

    const result = await deleteTodo(noteId, YES);

    expect(result.isError).toBe(true);
    expect(textOf(result)).toMatch(/is a note, not a to-do\. Use delete_note/);
    expect(questions).toEqual([]);
    expect(await inTrash(noteId)).toBe(false);
  });

  it("rejects an id that doesn't exist or a to-do already in the trash, without asking", async () => {
    await joplin.api.trashNote(todoId);

    for (const id of ["does-not-exist", todoId]) {
      const result = await deleteTodo(id, YES);
      expect(result.isError).toBe(true);
      expect(textOf(result)).toMatch(/No to-do with id/);
    }
    expect(questions).toEqual([]);
  });

  it("refuses to delete when the app can't ask the user", async () => {
    const noPromptsClient = await connectMapleLeaf({
      JOPLIN_PORT: String(joplin.port),
      JOPLIN_TOKEN: TEST_TOKEN,
    });
    try {
      const result = await noPromptsClient.callTool({
        name: "delete_todo",
        arguments: { todoId },
      });

      expect(result.isError).toBe(true);
      expect(textOf(result)).toMatch(/can't show confirmation prompts/);
      expect(await inTrash(todoId)).toBe(false);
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
        name: "delete_todo",
        arguments: { todoId: "anything" },
      });

      expect(result.isError).toBe(true);
      expect(textOf(result)).toMatch(/Can't reach Joplin/);
      expect(offlineQuestions).toEqual([]);
    } finally {
      await offlineClient.close();
    }
  });
});
