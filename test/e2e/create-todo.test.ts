import type { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { connectMapleLeaf, startJoplin, TEST_TOKEN, textOf } from "./helpers.js";

let joplin: Awaited<ReturnType<typeof startJoplin>>;
let client: Client;
let opsId: string;
let homeId: string;

beforeAll(async () => {
  joplin = await startJoplin();
  client = await connectMapleLeaf({ JOPLIN_PORT: String(joplin.port), JOPLIN_TOKEN: TEST_TOKEN });
  const workId = await joplin.api.createFolder("Work");
  opsId = await joplin.api.createFolder("Ops", workId);
  homeId = await joplin.api.createFolder("Home");
});

afterAll(async () => {
  await client?.close();
  await joplin?.container.stop();
});

const createTodo = (args: { title: string; body?: string; notebookId: string; due?: string }) =>
  client.callTool({ name: "create_todo", arguments: args });

type CreatedTodo = {
  id: string;
  title: string;
  notebookId: string;
  notebookPath: string;
  due: string | null;
  completed: boolean;
};
const todoOf = (result: Awaited<ReturnType<typeof createTodo>>) =>
  (result.structuredContent as { todo: CreatedTodo }).todo;

it("offers create_todo as a non-destructive write tool", async () => {
  const { tools } = await client.listTools();
  const tool = tools.find((t) => t.name === "create_todo");

  expect(tool).toBeDefined();
  expect(tool?.annotations?.readOnlyHint).toBe(false);
  expect(tool?.annotations?.destructiveHint).toBe(false);
  expect(tool?.inputSchema.required?.sort()).toEqual(["notebookId", "title"]);
});

describe("creating", () => {
  it("saves an open to-do with its body and due time in the notebook", async () => {
    const body = "Steps:\n\n- [ ] order a new cert\n- [ ] deploy it\n";

    const result = await createTodo({
      title: "Renew TLS certificate",
      body,
      notebookId: opsId,
      due: "2026-12-10T09:00:00+01:00",
    });
    const todo = todoOf(result);

    expect(result.isError).toBeFalsy();
    expect(todo).toMatchObject({
      title: "Renew TLS certificate",
      notebookId: opsId,
      notebookPath: "Work / Ops",
      completed: false,
    });
    // Same moment as asked for, whatever time zone the server runs in.
    expect(new Date(todo.due!).getTime()).toBe(Date.UTC(2026, 11, 10, 8, 0));
    expect(textOf(result)).toBe(
      `Created to-do "Renew TLS certificate" in "Work / Ops", due ${todo.due} (id: ${todo.id}).`
    );
    expect(await joplin.api.getNote(todo.id)).toMatchObject({
      title: "Renew TLS certificate",
      body,
      parent_id: opsId,
      is_todo: 1,
      todo_due: Date.UTC(2026, 11, 10, 8, 0),
      todo_completed: 0,
      deleted_time: 0,
    });
  });

  it("creates a to-do without a due date or body", async () => {
    const result = await createTodo({ title: "  Buy milk  ", notebookId: homeId });
    const todo = todoOf(result);

    expect(result.isError).toBeFalsy();
    expect(todo.due).toBeNull();
    expect(textOf(result)).toBe(
      `Created to-do "Buy milk" in "Home", no due date (id: ${todo.id}).`
    );
    expect(await joplin.api.getNote(todo.id)).toMatchObject({
      title: "Buy milk",
      body: "",
      is_todo: 1,
      todo_due: 0,
    });
  });

  it("refuses a second open to-do with the same title in the same notebook", async () => {
    const before = await joplin.api.noteTitles(homeId);

    const result = await createTodo({ title: "buy MILK", notebookId: homeId });

    expect(result.isError).toBe(true);
    expect(textOf(result)).toMatch(/^An open to-do "Buy milk" already exists in "Home" \(id: \w+\)\./);
    expect(await joplin.api.noteTitles(homeId)).toEqual(before);
  });

  it("refuses a title that a plain note in the notebook already has", async () => {
    await joplin.api.createNote("Backups", opsId);

    const result = await createTodo({ title: "Backups", notebookId: opsId });

    expect(result.isError).toBe(true);
    expect(textOf(result)).toMatch(/^A note "Backups" already exists in "Work \/ Ops"/);
  });

  it("adds a recurring task again once the last one is ticked off", async () => {
    const doneId = await joplin.api.createTodo("Pay rent", homeId);
    await joplin.api.completeTodo(doneId);

    const result = await createTodo({ title: "Pay rent", notebookId: homeId });

    expect(result.isError).toBeFalsy();
    expect(todoOf(result).id).not.toBe(doneId);
  });
});

describe("when something is wrong", () => {
  it("rejects a notebook id that doesn't exist", async () => {
    const result = await createTodo({ title: "Orphan", notebookId: "does-not-exist" });

    expect(result.isError).toBe(true);
    expect(textOf(result)).toMatch(/No notebook with id does-not-exist/);
  });

  it("rejects a due date without a time before touching Joplin", async () => {
    const before = await joplin.api.noteTitles(homeId);

    const result = await createTodo({ title: "Dentist", notebookId: homeId, due: "2026-12-10" });

    expect(result.isError).toBe(true);
    expect(await joplin.api.noteTitles(homeId)).toEqual(before);
  });

  it("reports Joplin not running as an error", async () => {
    const offlineClient = await connectMapleLeaf({ JOPLIN_PORT: "1", JOPLIN_TOKEN: TEST_TOKEN });
    try {
      const result = await offlineClient.callTool({
        name: "create_todo",
        arguments: { title: "Anything", notebookId: "x" },
      });

      expect(result.isError).toBe(true);
      expect(textOf(result)).toMatch(/Can't reach Joplin/);
    } finally {
      await offlineClient.close();
    }
  });
});
