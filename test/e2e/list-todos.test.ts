import type { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { connectMapleLeaf, startJoplin, TEST_TOKEN, textOf } from "./helpers.js";

const DAY = 24 * 60 * 60 * 1000;

let joplin: Awaited<ReturnType<typeof startJoplin>>;
let client: Client;
let workId: string;
let opsId: string;
let homeId: string;

// Seeded relative to now, so "overdue" and "due soon" stay true whenever the tests run.
beforeAll(async () => {
  joplin = await startJoplin();
  client = await connectMapleLeaf({ JOPLIN_PORT: String(joplin.port), JOPLIN_TOKEN: TEST_TOKEN });
  workId = await joplin.api.createFolder("Work");
  opsId = await joplin.api.createFolder("Ops", workId);
  homeId = await joplin.api.createFolder("Home");
  const now = Date.now();

  await joplin.api.createTodo("Renew cert", opsId, now - DAY); // overdue
  await joplin.api.createTodo("Write report", workId, now + 2 * DAY);
  await joplin.api.createTodo("Plan holidays", homeId, now + 60 * DAY);
  await joplin.api.createTodo("Buy milk", homeId); // no due date
  await joplin.api.completeTodo(await joplin.api.createTodo("Pay rent", homeId, now - 3 * DAY));
  await joplin.api.createNote("Kafka notes", workId); // a plain note, not a to-do
  await joplin.api.trashNote(await joplin.api.createTodo("Trashed task", workId));
  const oldId = await joplin.api.createFolder("Old project");
  await joplin.api.createTodo("Task in trashed notebook", oldId);
  await joplin.api.trashFolder(oldId);
});

afterAll(async () => {
  await client?.close();
  await joplin?.container.stop();
});

type ListedTodo = {
  id: string;
  title: string;
  notebookPath: string;
  due: string | null;
  completed: boolean;
  overdue: boolean;
};
type Listing = { todos: ListedTodo[]; hasMore: boolean; now: string };

const listTodos = (args: Record<string, unknown> = {}) =>
  client.callTool({ name: "list_todos", arguments: args });
const listingOf = (result: Awaited<ReturnType<typeof listTodos>>) =>
  result.structuredContent as Listing;
const titlesOf = (result: Awaited<ReturnType<typeof listTodos>>) =>
  listingOf(result).todos.map((t) => t.title);

it("offers list_todos as a read-only tool with no required arguments", async () => {
  const { tools } = await client.listTools();
  const tool = tools.find((t) => t.name === "list_todos");

  expect(tool).toBeDefined();
  expect(tool?.annotations?.readOnlyHint).toBe(true);
  expect(tool?.inputSchema.required ?? []).toEqual([]);
});

describe("listing", () => {
  it("lists every open to-do, soonest due first and undated last", async () => {
    const result = await listTodos();

    expect(result.isError).toBeFalsy();
    expect(titlesOf(result)).toEqual(["Renew cert", "Write report", "Plan holidays", "Buy milk"]);
  });

  it("leaves out done to-dos, plain notes and anything in the trash", async () => {
    const titles = titlesOf(await listTodos({ status: "all" }));

    expect(titles).toContain("Pay rent");
    expect(titles).not.toContain("Kafka notes");
    expect(titles).not.toContain("Trashed task");
    expect(titles).not.toContain("Task in trashed notebook");
  });

  it("marks overdue to-dos and gives notebook paths and the current time", async () => {
    const result = await listTodos();
    const { todos, now } = listingOf(result);
    const cert = todos.find((t) => t.title === "Renew cert")!;

    expect(cert).toMatchObject({ notebookPath: "Work / Ops", completed: false, overdue: true });
    expect(todos.find((t) => t.title === "Buy milk")).toMatchObject({ due: null, overdue: false });
    expect(Math.abs(new Date(now).getTime() - Date.now())).toBeLessThan(60_000);
    expect(textOf(result)).toMatch(/^Now: .+\n4 to-dos:\n- \[ \] Renew cert .+\(OVERDUE\)/);
  });

  it("lists only done to-dos", async () => {
    const result = await listTodos({ status: "done" });

    expect(titlesOf(result)).toEqual(["Pay rent"]);
    expect(listingOf(result).todos[0]).toMatchObject({ completed: true, overdue: false });
  });

  it("lists a notebook together with its sub-notebooks", async () => {
    expect(titlesOf(await listTodos({ notebookId: workId }))).toEqual(["Renew cert", "Write report"]);
    expect(titlesOf(await listTodos({ notebookId: opsId }))).toEqual(["Renew cert"]);
  });

  it("lists what's due before a time, overdue included, undated left out", async () => {
    const inAWeek = new Date(Date.now() + 7 * DAY).toISOString();

    expect(titlesOf(await listTodos({ dueBefore: inAWeek }))).toEqual(["Renew cert", "Write report"]);
  });

  it("stops at the limit and says there are more", async () => {
    const result = await listTodos({ limit: 2 });

    expect(titlesOf(result)).toEqual(["Renew cert", "Write report"]);
    expect(listingOf(result).hasMore).toBe(true);
    expect(textOf(result)).toMatch(/There are more\./);
  });

  it("says so when nothing matches", async () => {
    const empty = await joplin.api.createFolder("Empty");
    const result = await listTodos({ notebookId: empty });

    expect(result.isError).toBeFalsy();
    expect(listingOf(result).todos).toEqual([]);
    expect(textOf(result)).toMatch(/No to-dos found\.$/);
  });
});

describe("when something is wrong", () => {
  it("rejects a notebook id that doesn't exist", async () => {
    const result = await listTodos({ notebookId: "does-not-exist" });

    expect(result.isError).toBe(true);
    expect(textOf(result)).toMatch(/No notebook with id does-not-exist/);
  });

  it("rejects a dueBefore without a time", async () => {
    const result = await listTodos({ dueBefore: "2026-12-14" });

    expect(result.isError).toBe(true);
  });

  it("reports Joplin not running as an error", async () => {
    const offlineClient = await connectMapleLeaf({ JOPLIN_PORT: "1", JOPLIN_TOKEN: TEST_TOKEN });
    try {
      const result = await offlineClient.callTool({ name: "list_todos", arguments: {} });

      expect(result.isError).toBe(true);
      expect(textOf(result)).toMatch(/Can't reach Joplin/);
    } finally {
      await offlineClient.close();
    }
  });
});
