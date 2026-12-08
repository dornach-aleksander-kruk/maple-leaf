import type { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { afterAll, beforeAll, expect, it } from "vitest";
import { connectMapleLeaf, startJoplin, TEST_TOKEN, textOf } from "./helpers.js";

let joplin: Awaited<ReturnType<typeof startJoplin>>;
let client: Client;
let workId: string;

const restore = (itemId: string) =>
  client.callTool({ name: "restore_from_trash", arguments: { itemId } });

beforeAll(async () => {
  joplin = await startJoplin();
  client = await connectMapleLeaf({ JOPLIN_PORT: String(joplin.port), JOPLIN_TOKEN: TEST_TOKEN });
  workId = await joplin.api.createFolder("Work");
});

afterAll(async () => {
  await client?.close();
  await joplin?.container.stop();
});

it("offers restore_from_trash as a non-destructive tool", async () => {
  const { tools } = await client.listTools();
  const tool = tools.find((t) => t.name === "restore_from_trash");

  expect(tool?.annotations).toMatchObject({ readOnlyHint: false, destructiveHint: false });
  expect(tool?.inputSchema.required).toEqual(["itemId"]);
});

it("restores a note with its body and tags", async () => {
  const id = await joplin.api.createNote("Topics", workId, "partitions");
  await joplin.api.tagNote(await joplin.api.createTag("kafka"), id);
  await joplin.api.trashNote(id);

  const result = await restore(id);

  expect(result.isError).toBeFalsy();
  expect(textOf(result)).toBe('Restored note "Topics" to "Work".');
  expect(await joplin.api.getNote(id)).toMatchObject({
    deleted_time: 0,
    parent_id: workId,
    body: "partitions",
  });
  expect(await joplin.api.noteTags(id)).toEqual(["kafka"]);
});

it("restores a to-do as a to-do", async () => {
  const id = await joplin.api.createTodo("Renew cert", workId);
  await joplin.api.trashNote(id);

  expect(textOf(await restore(id))).toBe('Restored todo "Renew cert" to "Work".');
  expect(await joplin.api.getNote(id)).toMatchObject({ deleted_time: 0, is_todo: 1 });
});

it("restores a notebook with its sub-notebooks and notes", async () => {
  const oldId = await joplin.api.createFolder("Old", workId);
  const subId = await joplin.api.createFolder("Drafts", oldId);
  const planId = await joplin.api.createNote("Plan", oldId);
  const shipId = await joplin.api.createTodo("Ship it", subId);
  await joplin.api.trashFolder(oldId);

  // Neither can come back while the notebook around it is deleted.
  for (const id of [shipId, subId]) {
    const refused = await restore(id);
    expect(refused.isError).toBe(true);
    expect(textOf(refused)).toContain(`id: ${oldId}`);
  }
  expect((await joplin.api.getNote(shipId)).deleted_time).toBeGreaterThan(0);

  const result = await restore(oldId);

  expect(textOf(result)).toBe('Restored notebook "Work / Old" with 1 sub-notebook and 2 notes.');
  const folderIds = (await joplin.api.listFolders()).map((f) => f.id);
  expect(folderIds).toEqual(expect.arrayContaining([oldId, subId]));
  expect((await joplin.api.getNote(planId)).deleted_time).toBe(0);
  expect((await joplin.api.getNote(shipId)).deleted_time).toBe(0);
});

it("refuses what isn't in the trash and unknown ids", async () => {
  const live = await restore(workId);
  expect(live.isError).toBe(true);
  expect(textOf(live)).toMatch(/isn't in the trash/);

  const unknown = await restore("0".repeat(32));
  expect(unknown.isError).toBe(true);
  expect(textOf(unknown)).toMatch(/Call list_trash/);
});
