import type { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { connectMapleLeaf, startJoplin, TEST_TOKEN, textOf, type ElicitAnswer } from "./helpers.js";

// The client plays the user: questions are recorded and answered with the
// next answer queued by the test (or "no" when none is queued).

const YES: ElicitAnswer = { action: "accept", content: { confirm: true } };
const NO: ElicitAnswer = { action: "decline" };

const BODY = "# Topics\n\n- partitions\n- offsets\n";

let joplin: Awaited<ReturnType<typeof startJoplin>>;
let client: Client;
let answers: ElicitAnswer[] = [];
let questions: string[] = [];
let kafkaId: string;
let noteId: string;

beforeAll(async () => {
  joplin = await startJoplin();
  client = await connectMapleLeaf(
    { JOPLIN_PORT: String(joplin.port), JOPLIN_TOKEN: TEST_TOKEN },
    {
      onElicit: (message) => {
        questions.push(message);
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

// A fresh note per test, with a unique title so renames don't clash.
let counter = 0;
beforeEach(async () => {
  answers = [];
  questions = [];
  noteId = await joplin.api.createNote(`Topics ${++counter}`, kafkaId, BODY);
});

const updateNote = (args: Record<string, unknown>, ...userAnswers: ElicitAnswer[]) => {
  answers = userAnswers;
  return client.callTool({ name: "update_note", arguments: { noteId, ...args } });
};

type Result = { updated: boolean; note: { id: string; title: string; updatedTime: string } };
const resultOf = (r: Awaited<ReturnType<typeof updateNote>>) => r.structuredContent as Result;
const bodyOf = async (id = noteId) => (await joplin.api.getNote(id)).body;

/** The note's updatedTime as the tools report it, like the model gets it from get_note. */
const updatedTimeOf = async () => {
  const result = await client.callTool({ name: "get_note", arguments: { noteId } });
  return (result.structuredContent as Result).note.updatedTime;
};

it("offers update_note as a destructive, non-idempotent write tool", async () => {
  const { tools } = await client.listTools();
  const tool = tools.find((t) => t.name === "update_note");

  expect(tool).toBeDefined();
  expect(tool?.annotations).toMatchObject({
    readOnlyHint: false,
    destructiveHint: true,
    idempotentHint: false,
  });
  expect(tool?.inputSchema.required).toEqual(["noteId"]);
});

describe("changing without asking", () => {
  it("appends to the end, continuing the list", async () => {
    const result = await updateNote({ append: "- consumer groups" });

    expect(result.isError).toBeFalsy();
    expect(textOf(result)).toBe(
      `Updated note "Topics ${counter}" in "Backend / Kafka" (id: ${noteId}): appended 17 characters.`
    );
    expect(await bodyOf()).toBe(`${BODY}- consumer groups`);
    expect(questions).toEqual([]);
  });

  it("replaces one exact passage", async () => {
    const result = await updateNote({ find: "- offsets", replaceWith: "- offsets (committed per group)" });

    expect(textOf(result)).toMatch(/: replaced one passage\.$/);
    expect(await bodyOf()).toBe("# Topics\n\n- partitions\n- offsets (committed per group)\n");
    expect(questions).toEqual([]);
  });

  it("renames, leaving the body as it was", async () => {
    const result = await updateNote({ title: `Kafka topics ${counter}` });

    expect(textOf(result)).toMatch(/: renamed from "Topics \d+"\.$/);
    expect(await joplin.api.getNote(noteId)).toMatchObject({
      title: `Kafka topics ${counter}`,
      body: BODY,
      parent_id: kafkaId,
    });
  });

  it("renames and appends in one call", async () => {
    const result = await updateNote({ title: `Renamed ${counter}`, append: "- lag" });

    expect(textOf(result)).toMatch(/: renamed from "Topics \d+", appended 5 characters\.$/);
    expect(await bodyOf()).toBe(`${BODY}- lag`);
  });

  it("edits the body of a to-do, keeping it a to-do", async () => {
    const todoId = await joplin.api.createTodo("Renew cert", kafkaId);

    const result = await client.callTool({
      name: "update_note",
      arguments: { noteId: todoId, append: "Ask ops for the CSR." },
    });

    expect(result.isError).toBeFalsy();
    expect(await joplin.api.getNote(todoId)).toMatchObject({
      body: "Ask ops for the CSR.",
      is_todo: 1,
    });
  });

  it("says nothing changed when the values are already like that", async () => {
    const result = await updateNote({ title: `Topics ${counter}`, find: "offsets", replaceWith: "offsets" });

    expect(result.isError).toBeFalsy();
    expect(resultOf(result).updated).toBe(false);
    expect(textOf(result)).toMatch(/nothing changed/);
  });
});

describe("replacing the whole body", () => {
  it("asks first, saying how much text is lost, then replaces it", async () => {
    const result = await updateNote({ body: "Rewritten." }, YES);

    expect(questions).toEqual([
      `Replace the whole text of note "Topics ${counter}" in "Backend / Kafka"? ` +
        `The current text (${BODY.length} characters) will be overwritten.`,
    ]);
    expect(textOf(result)).toMatch(/: replaced the whole body\.$/);
    expect(await bodyOf()).toBe("Rewritten.");
  });

  it("keeps the note when the user says no", async () => {
    const result = await updateNote({ body: "Rewritten." }, NO);

    expect(result.isError).toBeFalsy();
    expect(resultOf(result).updated).toBe(false);
    expect(textOf(result)).toMatch(/didn't confirm/);
    expect(await bodyOf()).toBe(BODY);
  });

  it("doesn't ask when the new body is the same as the old one", async () => {
    const result = await updateNote({ body: BODY }, YES);

    expect(questions).toEqual([]);
    expect(resultOf(result).updated).toBe(false);
  });

  it("refuses when the app can't ask the user, but still allows append", async () => {
    const noPromptsClient = await connectMapleLeaf({
      JOPLIN_PORT: String(joplin.port),
      JOPLIN_TOKEN: TEST_TOKEN,
    });
    try {
      const replace = await noPromptsClient.callTool({
        name: "update_note",
        arguments: { noteId, body: "Rewritten." },
      });
      const append = await noPromptsClient.callTool({
        name: "update_note",
        arguments: { noteId, append: "- more" },
      });

      expect(replace.isError).toBe(true);
      expect(textOf(replace)).toMatch(/can't show confirmation prompts/);
      expect(append.isError).toBeFalsy();
      expect(await bodyOf()).toBe(`${BODY}- more`);
    } finally {
      await noPromptsClient.close();
    }
  });
});

describe("protecting changes made in the meantime", () => {
  it("saves when the note hasn't changed since it was read", async () => {
    const result = await updateNote({ append: "- lag", expectedUpdatedTime: await updatedTimeOf() });

    expect(result.isError).toBeFalsy();
  });

  it("refuses when the user edited the note since it was read", async () => {
    const seen = await updatedTimeOf();
    await new Promise((resolve) => setTimeout(resolve, 10)); // a later updated_time
    await joplin.api.editNote(noteId, "Edited in Joplin.");

    const result = await updateNote({ append: "- lag", expectedUpdatedTime: seen });

    expect(result.isError).toBe(true);
    expect(textOf(result)).toMatch(/changed since you read it/);
    expect(await bodyOf()).toBe("Edited in Joplin.");
  });
});

describe("when something is wrong", () => {
  it.each([
    ["no change", {}, /Nothing to change/],
    ["two body changes", { append: "x", body: "y" }, /only one of/],
    ["find without replaceWith", { find: "offsets" }, /go together/],
    ["find that isn't in the note", { find: "nope", replaceWith: "x" }, /isn't in the note/],
    ["find that's ambiguous", { find: "- ", replaceWith: "* " }, /occurs 2 times/],
  ])("rejects %s, saving nothing", async (_, args, message) => {
    const result = await updateNote(args);

    expect(result.isError).toBe(true);
    expect(textOf(result)).toMatch(message);
    expect(await bodyOf()).toBe(BODY);
  });

  it("doesn't rename when the body change fails", async () => {
    await updateNote({ title: `Should not stick ${counter}`, find: "nope", replaceWith: "x" });

    expect((await joplin.api.getNote(noteId)).title).toBe(`Topics ${counter}`);
  });

  it("refuses a title another note in the notebook has", async () => {
    await joplin.api.createNote(`Taken ${counter}`, kafkaId);

    const result = await updateNote({ title: `taken ${counter}` });

    expect(result.isError).toBe(true);
    expect(textOf(result)).toMatch(/already exists in "Backend \/ Kafka"/);
  });

  it("rejects an id that doesn't exist or a note in the trash", async () => {
    await joplin.api.trashNote(noteId);

    for (const id of ["does-not-exist", noteId]) {
      const result = await client.callTool({ name: "update_note", arguments: { noteId: id, append: "x" } });
      expect(result.isError).toBe(true);
      expect(textOf(result)).toMatch(/No note with id/);
    }
  });

  it("reports Joplin not running as an error", async () => {
    const offlineClient = await connectMapleLeaf({ JOPLIN_PORT: "1", JOPLIN_TOKEN: TEST_TOKEN });
    try {
      const result = await offlineClient.callTool({
        name: "update_note",
        arguments: { noteId: "x", append: "y" },
      });

      expect(result.isError).toBe(true);
      expect(textOf(result)).toMatch(/Can't reach Joplin/);
    } finally {
      await offlineClient.close();
    }
  });
});
