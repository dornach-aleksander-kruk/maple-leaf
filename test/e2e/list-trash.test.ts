import type { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { connectMapleLeaf, startJoplin, TEST_TOKEN, textOf } from "./helpers.js";

let joplin: Awaited<ReturnType<typeof startJoplin>>;
let client: Client;

type Item = {
  type: string;
  id: string;
  title: string;
  path: string;
  deletedTime: string;
  notebookCount?: number;
  noteCount?: number;
};
type Listing = { items: Item[]; hasMore: boolean };

const listTrash = (args: Record<string, unknown> = {}) =>
  client.callTool({ name: "list_trash", arguments: args });
const listingOf = (result: Awaited<ReturnType<typeof listTrash>>) => result.structuredContent as Listing;

/** Joplin stores times in ms; a short pause keeps the deletion order unambiguous. */
const pause = () => new Promise((resolve) => setTimeout(resolve, 10));

beforeAll(async () => {
  joplin = await startJoplin();
  client = await connectMapleLeaf({ JOPLIN_PORT: String(joplin.port), JOPLIN_TOKEN: TEST_TOKEN });
});

afterAll(async () => {
  await client?.close();
  await joplin?.container.stop();
});

it("offers list_trash as a read-only tool with no required arguments", async () => {
  const { tools } = await client.listTools();
  const tool = tools.find((t) => t.name === "list_trash");

  expect(tool).toBeDefined();
  expect(tool?.annotations?.readOnlyHint).toBe(true);
  expect(tool?.inputSchema.required ?? []).toEqual([]);
});

// Runs first: the fresh Joplin's trash starts out empty.
it("says when the trash is empty", async () => {
  const result = await listTrash();

  expect(result.isError).toBeFalsy();
  expect(listingOf(result).items).toEqual([]);
  expect(textOf(result)).toBe("The trash is empty.");
});

describe("with things in the trash", () => {
  let oldId: string;
  let topicsId: string;
  let todoId: string;

  beforeAll(async () => {
    const backendId = await joplin.api.createFolder("Backend");
    const kafkaId = await joplin.api.createFolder("Kafka", backendId);
    await joplin.api.createNote("Kept", kafkaId);

    // A notebook with a sub-notebook and notes, deleted as a whole.
    oldId = await joplin.api.createFolder("Old project", backendId);
    const subId = await joplin.api.createFolder("Drafts", oldId);
    await joplin.api.createNote("Plan", oldId);
    await joplin.api.createTodo("Ship it", subId);
    await joplin.api.trashFolder(oldId);
    await pause();

    // A note and a to-do deleted on their own.
    topicsId = await joplin.api.createNote("Topics", kafkaId);
    await joplin.api.trashNote(topicsId);
    await pause();
    todoId = await joplin.api.createTodo("Renew cert", backendId);
    await joplin.api.trashNote(todoId);
  });

  it("lists what was deleted, newest first, with where it was", async () => {
    const result = await listTrash();
    const { items, hasMore } = listingOf(result);

    expect(result.isError).toBeFalsy();
    expect(hasMore).toBe(false);
    expect(items.map(({ type, id, title, path }) => ({ type, id, title, path }))).toEqual([
      { type: "todo", id: todoId, title: "Renew cert", path: "Backend" },
      { type: "note", id: topicsId, title: "Topics", path: "Backend / Kafka" },
      { type: "notebook", id: oldId, title: "Old project", path: "Backend / Old project" },
    ]);
  });

  it("counts what went to the trash with a notebook instead of listing it", async () => {
    const { items } = listingOf(await listTrash());
    const titles = items.map((i) => i.title);

    expect(items.find((i) => i.id === oldId)).toMatchObject({ notebookCount: 1, noteCount: 2 });
    expect(titles).not.toContain("Plan");
    expect(titles).not.toContain("Ship it");
    expect(titles).not.toContain("Drafts");
  });

  it("leaves out notes and notebooks that aren't in the trash", async () => {
    const titles = listingOf(await listTrash()).items.map((i) => i.title);

    expect(titles).not.toContain("Kept");
    expect(titles).not.toContain("Kafka");
    expect(titles).not.toContain("Backend");
  });

  it("gives deletion times in local ISO 8601, close to now", async () => {
    const { items } = listingOf(await listTrash());

    for (const item of items) {
      expect(item.deletedTime).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}[+-]\d{2}:\d{2}$/);
      expect(Math.abs(new Date(item.deletedTime).getTime() - Date.now())).toBeLessThan(5 * 60_000);
    }
  });

  it("describes the items in text, and says they can be restored", async () => {
    const text = textOf(await listTrash());

    expect(text).toMatch(/^3 items in the trash, newest first:\n- todo "Renew cert"/);
    expect(text).toMatch(/notebook "Old project" .+ with 1 sub-notebook and 2 notes/);
    expect(text).toMatch(/They can be restored from the trash in Joplin\.$/);
  });

  it("stops at the limit and says there are more", async () => {
    const result = await listTrash({ limit: 1 });

    expect(listingOf(result).items.map((i) => i.title)).toEqual(["Renew cert"]);
    expect(listingOf(result).hasMore).toBe(true);
  });
});

describe("when something is wrong", () => {
  it("rejects a limit out of range", async () => {
    const result = await listTrash({ limit: 0 });

    expect(result.isError).toBe(true);
  });

  it("reports Joplin not running as an error", async () => {
    const offlineClient = await connectMapleLeaf({ JOPLIN_PORT: "1", JOPLIN_TOKEN: TEST_TOKEN });
    try {
      const result = await offlineClient.callTool({ name: "list_trash", arguments: {} });

      expect(result.isError).toBe(true);
      expect(textOf(result)).toMatch(/Can't reach Joplin/);
    } finally {
      await offlineClient.close();
    }
  });
});
