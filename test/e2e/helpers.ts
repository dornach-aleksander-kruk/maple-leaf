import path from "node:path";
import { fileURLToPath } from "node:url";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import {
  getDefaultEnvironment,
  StdioClientTransport,
} from "@modelcontextprotocol/sdk/client/stdio.js";
import { GenericContainer, Wait, type StartedTestContainer } from "testcontainers";

const here = path.dirname(fileURLToPath(import.meta.url));
const serverEntry = path.resolve(here, "../../dist/index.js");

export const TEST_TOKEN = "test-token";
const API_PORT = 41185; // socat's port inside the container, see joplin/Dockerfile

/**
 * Starts a fresh Joplin in Docker. Each call gets an empty profile,
 * so test files don't see each other's data.
 */
export async function startJoplin() {
  const image = await GenericContainer.fromDockerfile(path.join(here, "joplin")).build(
    "maple-leaf-joplin-test",
    { deleteOnExit: false } // keep the image cached for the next run
  );

  const container: StartedTestContainer = await image
    .withEnvironment({ JOPLIN_TOKEN: TEST_TOKEN })
    .withExposedPorts(API_PORT)
    .withWaitStrategy(
      Wait.forHttp("/ping", API_PORT).forResponsePredicate((body) => body === "JoplinClipperServer")
    )
    .start();

  const port = container.getMappedPort(API_PORT);
  return { container, port, api: joplinApi(port) };
}

/** Direct Data API access, for seeding data the way a user would in the app. */
function joplinApi(port: number) {
  const url = (p: string) => `http://localhost:${port}${p}?token=${TEST_TOKEN}`;

  return {
    async createFolder(title: string, parentId = ""): Promise<string> {
      const response = await fetch(url("/folders"), {
        method: "POST",
        body: JSON.stringify({ title, parent_id: parentId }),
      });
      if (!response.ok) throw new Error(`createFolder failed: ${response.status}`);
      return ((await response.json()) as { id: string }).id;
    },

    /** All folders straight from Joplin, to check what really got saved. */
    async listFolders(): Promise<Array<{ id: string; title: string; parent_id: string }>> {
      const response = await fetch(`${url("/folders")}&fields=id,title,parent_id&limit=100`);
      if (!response.ok) throw new Error(`listFolders failed: ${response.status}`);
      return ((await response.json()) as { items: [] }).items;
    },

    /** Moves the folder to Joplin's trash (it isn't gone for good). */
    async trashFolder(id: string): Promise<void> {
      const response = await fetch(url(`/folders/${id}`), { method: "DELETE" });
      if (!response.ok) throw new Error(`trashFolder failed: ${response.status}`);
    },
  };
}

/**
 * Starts Maple Leaf the way a harness does: as a child process over stdio,
 * with a real MCP client on the other end.
 */
export async function connectMapleLeaf(env: { JOPLIN_PORT: string; JOPLIN_TOKEN: string }) {
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [serverEntry],
    env: { ...getDefaultEnvironment(), ...env },
    stderr: "ignore",
  });
  const client = new Client({ name: "maple-leaf-e2e", version: "0.0.0" });
  await client.connect(transport);
  return client;
}

/** The text of the first content block of a tool result. */
export function textOf(result: Awaited<ReturnType<Client["callTool"]>>): string {
  const [first] = result.content as Array<{ type: string; text: string }>;
  return first.text;
}
