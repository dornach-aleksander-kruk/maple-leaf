import type { Client } from "@modelcontextprotocol/sdk/client/index.js";
import type { StartedTestContainer } from "testcontainers";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { connectMapleLeaf, startJoplin, TEST_TOKEN, textOf } from "./helpers.js";

// Tests in this file run in order and share one Joplin, so later tests
// see the notebooks created by earlier ones.

let joplin: Awaited<ReturnType<typeof startJoplin>>;
let container: StartedTestContainer;
let client: Client;

beforeAll(async () => {
  joplin = await startJoplin();
  container = joplin.container;
  client = await connectMapleLeaf({ JOPLIN_PORT: String(joplin.port), JOPLIN_TOKEN: TEST_TOKEN });
});

afterAll(async () => {
  await client?.close();
  await container?.stop();
});

const listNotebooks = () => client.callTool({ name: "list_notebooks", arguments: {} });

it("offers list_notebooks as a read-only tool", async () => {
  const { tools } = await client.listTools();
  const tool = tools.find((t) => t.name === "list_notebooks");

  expect(tool).toBeDefined();
  expect(tool?.annotations?.readOnlyHint).toBe(true);
});

it("says there are no notebooks in an empty Joplin", async () => {
  const result = await listNotebooks();

  expect(result.isError).toBeFalsy();
  expect(textOf(result)).toBe("No notebooks yet.");
  expect(result.structuredContent).toEqual({ notebooks: [] });
});

describe("with notebooks", () => {
  const ids: Record<string, string> = {};

  beforeAll(async () => {
    ids.backend = await joplin.api.createFolder("Backend");
    ids.node = await joplin.api.createFolder("Node.js", ids.backend);
    ids.linux = await joplin.api.createFolder("Linux");
    ids.ai = await joplin.api.createFolder("AI");
  });

  it("returns the tree as text, with ids", async () => {
    const result = await listNotebooks();

    expect(textOf(result)).toBe(
      [
        `- AI (id: ${ids.ai})`,
        `- Backend (id: ${ids.backend})`,
        `  - Node.js (id: ${ids.node})`,
        `- Linux (id: ${ids.linux})`,
      ].join("\n")
    );
  });

  it("returns full paths in structuredContent", async () => {
    const result = await listNotebooks();

    expect(result.structuredContent).toEqual({
      notebooks: [
        { id: ids.ai, title: "AI", path: "AI", parentId: null },
        { id: ids.backend, title: "Backend", path: "Backend", parentId: null },
        { id: ids.node, title: "Node.js", path: "Backend / Node.js", parentId: ids.backend },
        { id: ids.linux, title: "Linux", path: "Linux", parentId: null },
      ],
    });
  });

  it("leaves out notebooks in the trash", async () => {
    const trashed = await joplin.api.createFolder("Old stuff");
    await joplin.api.trashFolder(trashed);

    const result = await listNotebooks();

    expect(textOf(result)).not.toContain("Old stuff");
  });

  it("collects every page when there are more than 100 notebooks", async () => {
    // The Data API returns at most 100 items per page.
    const parent = await joplin.api.createFolder("Many");
    for (let i = 0; i < 120; i++) {
      await joplin.api.createFolder(`Child ${String(i).padStart(3, "0")}`, parent);
    }

    const result = await listNotebooks();
    const { notebooks } = result.structuredContent as { notebooks: Array<{ path: string }> };

    // 4 from before + "Many" + 120 children
    expect(notebooks).toHaveLength(125);
    expect(notebooks.map((n) => n.path)).toContain("Many / Child 119");
  });
});

describe("when something is wrong", () => {
  it("reports a bad token as an error", async () => {
    const badClient = await connectMapleLeaf({
      JOPLIN_PORT: String(joplin.port),
      JOPLIN_TOKEN: "wrong-token",
    });
    try {
      const result = await badClient.callTool({ name: "list_notebooks", arguments: {} });

      expect(result.isError).toBe(true);
      expect(textOf(result)).toMatch(/rejected the token/);
      // Says where to find the right one, not just that it's wrong.
      expect(textOf(result)).toMatch(/Web Clipper/);
    } finally {
      await badClient.close();
    }
  });

  it("reports Joplin not running as an error", async () => {
    // Port 1 is reserved and nothing listens there.
    const offlineClient = await connectMapleLeaf({ JOPLIN_PORT: "1", JOPLIN_TOKEN: TEST_TOKEN });
    try {
      const result = await offlineClient.callTool({ name: "list_notebooks", arguments: {} });

      expect(result.isError).toBe(true);
      expect(textOf(result)).toMatch(/Can't reach Joplin/);
    } finally {
      await offlineClient.close();
    }
  });
});
