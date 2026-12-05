import type { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { connectMapleLeaf, startJoplin, TEST_TOKEN, textOf } from "./helpers.js";

const DUE = Date.UTC(2026, 11, 10, 8);

let joplin: Awaited<ReturnType<typeof startJoplin>>;
let client: Client;
let opsId: string;

beforeAll(async () => {
  joplin = await startJoplin();
  client = await connectMapleLeaf({ JOPLIN_PORT: String(joplin.port), JOPLIN_TOKEN: TEST_TOKEN });
  opsId = await joplin.api.createFolder("Ops");
});

afterAll(async () => {
  await client?.close();
  await joplin?.container.stop();
});

const updateTodo = (args: Record<string, unknown>) =>
  client.callTool({ name: "update_todo", arguments: args });

type UpdatedTodo = { id: string; title: string; due: string | null; completed: boolean };
const todoOf = (result: Awaited<ReturnType<typeof updateTodo>>) =>
  (result.structuredContent as { todo: UpdatedTodo }).todo;

/** A fresh to-do per test, so tests don't depend on each other's changes. */
let counter = 0;
const newTodo = (title = `Task ${++counter}`, due = DUE) => joplin.api.createTodo(title, opsId, due);

it("offers update_todo as an idempotent, non-destructive write tool", async () => {
  const { tools } = await client.listTools();
  const tool = tools.find((t) => t.name === "update_todo");

  expect(tool).toBeDefined();
  expect(tool?.annotations).toMatchObject({
    readOnlyHint: false,
    destructiveHint: false,
    idempotentHint: true,
  });
  expect(tool?.inputSchema.required).toEqual(["todoId"]);
});

describe("updating", () => {
  it("ticks a to-do off and says so", async () => {
    const id = await newTodo("Renew cert");

    const result = await updateTodo({ todoId: id, completed: true });

    expect(result.isError).toBeFalsy();
    expect(todoOf(result).completed).toBe(true);
    expect(textOf(result)).toBe(`To-do "Renew cert" in "Ops" (id: ${id}): ticked off as done.`);
    expect((await joplin.api.getNote(id)).todo_completed).toBeGreaterThan(0);
  });

  it("keeps the completion time when ticked off twice", async () => {
    const id = await newTodo();
    await updateTodo({ todoId: id, completed: true });
    const firstTime = (await joplin.api.getNote(id)).todo_completed;

    const result = await updateTodo({ todoId: id, completed: true });

    expect(result.isError).toBeFalsy();
    expect(textOf(result)).toMatch(/nothing changed, it was already like that\.$/);
    expect((await joplin.api.getNote(id)).todo_completed).toBe(firstTime);
  });

  it("reopens a done to-do", async () => {
    const id = await newTodo();
    await joplin.api.completeTodo(id);

    const result = await updateTodo({ todoId: id, completed: false });

    expect(textOf(result)).toMatch(/: reopened\.$/);
    expect((await joplin.api.getNote(id)).todo_completed).toBe(0);
  });

  it("moves the due date and gives the old one back", async () => {
    const id = await newTodo();

    const result = await updateTodo({ todoId: id, due: "2026-12-12T09:00:00Z" });

    expect(new Date(todoOf(result).due!).getTime()).toBe(Date.UTC(2026, 11, 12, 9));
    expect(textOf(result)).toMatch(/: due moved from \S+ to \S+\.$/);
    expect((await joplin.api.getNote(id)).todo_due).toBe(Date.UTC(2026, 11, 12, 9));
  });

  it("removes the due date with null", async () => {
    const id = await newTodo();

    const result = await updateTodo({ todoId: id, due: null });

    expect(todoOf(result).due).toBeNull();
    expect(textOf(result)).toMatch(/ to none\.$/);
    expect((await joplin.api.getNote(id)).todo_due).toBe(0);
  });

  it("renames, leaving the body and everything else as it was", async () => {
    const id = await newTodo("Old name");

    const result = await updateTodo({ todoId: id, title: " New name " });

    expect(textOf(result)).toMatch(/: renamed from "Old name"\.$/);
    expect(await joplin.api.getNote(id)).toMatchObject({
      title: "New name",
      todo_due: DUE,
      todo_completed: 0,
      is_todo: 1,
      parent_id: opsId,
    });
  });

  it("changes the case of its own title", async () => {
    const id = await newTodo("buy milk");

    const result = await updateTodo({ todoId: id, title: "Buy milk" });

    expect(result.isError).toBeFalsy();
    expect((await joplin.api.getNote(id)).title).toBe("Buy milk");
  });
});

describe("when something is wrong", () => {
  it("refuses a title another open to-do in the notebook has", async () => {
    await newTodo("Backups");
    const id = await newTodo("Restore test");

    const result = await updateTodo({ todoId: id, title: "backups" });

    expect(result.isError).toBe(true);
    expect(textOf(result)).toMatch(/^An open to-do "Backups" already exists in "Ops"/);
    expect((await joplin.api.getNote(id)).title).toBe("Restore test");
  });

  it("asks for at least one change", async () => {
    const result = await updateTodo({ todoId: await newTodo() });

    expect(result.isError).toBe(true);
    expect(textOf(result)).toMatch(/Nothing to change/);
  });

  it("refuses a plain note", async () => {
    const id = await joplin.api.createNote("Kafka notes", opsId);

    const result = await updateTodo({ todoId: id, completed: true });

    expect(result.isError).toBe(true);
    expect(textOf(result)).toMatch(/is a note, not a to-do/);
    expect((await joplin.api.getNote(id)).is_todo).toBe(0);
  });

  it("refuses an id that doesn't exist or a to-do in the trash", async () => {
    const trashed = await newTodo();
    await joplin.api.trashNote(trashed);

    for (const todoId of ["does-not-exist", trashed]) {
      const result = await updateTodo({ todoId, completed: true });
      expect(result.isError).toBe(true);
      expect(textOf(result)).toMatch(/No to-do with id/);
    }
  });

  it("reports Joplin not running as an error", async () => {
    const offlineClient = await connectMapleLeaf({ JOPLIN_PORT: "1", JOPLIN_TOKEN: TEST_TOKEN });
    try {
      const result = await offlineClient.callTool({
        name: "update_todo",
        arguments: { todoId: "x", completed: true },
      });

      expect(result.isError).toBe(true);
      expect(textOf(result)).toMatch(/Can't reach Joplin/);
    } finally {
      await offlineClient.close();
    }
  });
});
