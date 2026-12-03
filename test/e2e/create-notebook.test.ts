import type { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { connectMapleLeaf, startJoplin, TEST_TOKEN, textOf } from "./helpers.js";

// Tests in this file run in order and share one Joplin (separate from the
// one in list-notebooks.test.ts), so later tests see earlier notebooks.

let joplin: Awaited<ReturnType<typeof startJoplin>>;
let client: Client;

beforeAll(async () => {
  joplin = await startJoplin();
  client = await connectMapleLeaf({ JOPLIN_PORT: String(joplin.port), JOPLIN_TOKEN: TEST_TOKEN });
});

afterAll(async () => {
  await client?.close();
  await joplin?.container.stop();
});

const createNotebook = (args: { title: string; parentId?: string }) =>
  client.callTool({ name: "create_notebook", arguments: args });

type CreatedNotebook = { id: string; title: string; path: string; parentId: string | null };
const notebookOf = (result: Awaited<ReturnType<typeof createNotebook>>) =>
  (result.structuredContent as { notebook: CreatedNotebook }).notebook;

it("offers create_notebook as a non-destructive write tool", async () => {
  const { tools } = await client.listTools();
  const tool = tools.find((t) => t.name === "create_notebook");

  expect(tool).toBeDefined();
  expect(tool?.annotations?.readOnlyHint).toBe(false);
  expect(tool?.annotations?.destructiveHint).toBe(false);
  expect(tool?.inputSchema.required).toEqual(["title"]);
});

describe("creating", () => {
  let backendId: string;

  it("creates a top-level notebook", async () => {
    const result = await createNotebook({ title: "Backend" });
    const notebook = notebookOf(result);
    backendId = notebook.id;

    expect(result.isError).toBeFalsy();
    expect(notebook).toMatchObject({ title: "Backend", path: "Backend", parentId: null });
    expect(textOf(result)).toBe(`Created notebook "Backend" (id: ${notebook.id}).`);
    expect(await joplin.api.listFolders()).toEqual([
      { id: notebook.id, title: "Backend", parent_id: "" },
    ]);
  });

  it("creates a notebook inside another one", async () => {
    const result = await createNotebook({ title: "Kafka", parentId: backendId });
    const notebook = notebookOf(result);

    expect(result.isError).toBeFalsy();
    expect(notebook).toMatchObject({ title: "Kafka", path: "Backend / Kafka", parentId: backendId });
    expect(await joplin.api.listFolders()).toContainEqual({
      id: notebook.id,
      title: "Kafka",
      parent_id: backendId,
    });
  });

  it("builds the full path for deeper nesting", async () => {
    const kafka = (await joplin.api.listFolders()).find((f) => f.title === "Kafka")!;
    const result = await createNotebook({ title: "Consumers", parentId: kafka.id });

    expect(notebookOf(result).path).toBe("Backend / Kafka / Consumers");
  });

  it("trims spaces around the title", async () => {
    const result = await createNotebook({ title: "  Linux  " });

    expect(notebookOf(result).title).toBe("Linux");
  });

  it("shows new notebooks in list_notebooks", async () => {
    const result = await client.callTool({ name: "list_notebooks", arguments: {} });

    expect(textOf(result)).toMatch(/- Backend .*\n {2}- Kafka .*\n {4}- Consumers .*\n- Linux /);
  });

  it("allows the same title under a different parent", async () => {
    // "Kafka" exists inside Backend, but not at the top level.
    const result = await createNotebook({ title: "Kafka" });

    expect(result.isError).toBeFalsy();
    expect(notebookOf(result).path).toBe("Kafka");
  });

  describe("duplicates", () => {
    it("refuses a notebook that already exists in the same place, and points to it", async () => {
      const before = await joplin.api.listFolders();

      const result = await createNotebook({ title: "backend " });

      expect(result.isError).toBe(true);
      expect(textOf(result)).toBe(
        `Notebook "Backend" already exists (id: ${backendId}). Use it instead of creating a new one.`
      );
      expect(await joplin.api.listFolders()).toHaveLength(before.length);
    });

    it("refuses a duplicate inside a parent too", async () => {
      const result = await createNotebook({ title: "KAFKA", parentId: backendId });

      expect(result.isError).toBe(true);
      expect(textOf(result)).toMatch(/^Notebook "Backend \/ Kafka" already exists/);
    });
  });
});

describe("when something is wrong", () => {
  it("rejects a parent id that doesn't exist", async () => {
    const before = await joplin.api.listFolders();

    const result = await createNotebook({ title: "Orphan", parentId: "does-not-exist" });

    expect(result.isError).toBe(true);
    expect(textOf(result)).toMatch(/No notebook with id does-not-exist/);
    expect(await joplin.api.listFolders()).toHaveLength(before.length);
  });

  it("rejects a parent that's in the trash", async () => {
    const trashedId = await joplin.api.createFolder("Old stuff");
    await joplin.api.trashFolder(trashedId);

    const result = await createNotebook({ title: "Inside trash", parentId: trashedId });

    expect(result.isError).toBe(true);
    expect(textOf(result)).toMatch(/No notebook with id/);
  });

  it("rejects a blank title before touching Joplin", async () => {
    const result = await createNotebook({ title: "   " });

    expect(result.isError).toBe(true);
    expect(textOf(result)).toMatch(/Title can't be empty/);
  });

  it("reports Joplin not running as an error", async () => {
    const offlineClient = await connectMapleLeaf({ JOPLIN_PORT: "1", JOPLIN_TOKEN: TEST_TOKEN });
    try {
      const result = await offlineClient.callTool({
        name: "create_notebook",
        arguments: { title: "Anything" },
      });

      expect(result.isError).toBe(true);
      expect(textOf(result)).toMatch(/Can't reach Joplin/);
    } finally {
      await offlineClient.close();
    }
  });
});
