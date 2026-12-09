import path from "node:path";
import { fileURLToPath } from "node:url";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import {
  getDefaultEnvironment,
  StdioClientTransport,
} from "@modelcontextprotocol/sdk/client/stdio.js";
import { ElicitRequestSchema, type ElicitResult } from "@modelcontextprotocol/sdk/types.js";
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

/** A note as Joplin stores it, for checking what the tools saved. */
type StoredNote = {
  id: string;
  title: string;
  body: string;
  parent_id: string;
  /** 0, or when the note was moved to the trash. */
  deleted_time: number;
  /** 1 for a to-do, 0 for a plain note. */
  is_todo: number;
  /** When a to-do is due (ms since the epoch), 0 for no due date. */
  todo_due: number;
  /** When a to-do was ticked off (ms since the epoch), 0 while it's open. */
  todo_completed: number;
};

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

    async createNote(title: string, parentId: string, body = ""): Promise<string> {
      const response = await fetch(url("/notes"), {
        method: "POST",
        body: JSON.stringify({ title, parent_id: parentId, body }),
      });
      if (!response.ok) throw new Error(`createNote failed: ${response.status}`);
      return ((await response.json()) as { id: string }).id;
    },

    /**
     * A note straight from Joplin, to check what really got saved. Notes in
     * the trash are returned too, with deleted_time set.
     */
    async getNote(id: string): Promise<StoredNote> {
      const fields = "id,title,body,parent_id,deleted_time,is_todo,todo_due,todo_completed";
      const response = await fetch(`${url(`/notes/${id}`)}&fields=${fields}`);
      if (!response.ok) throw new Error(`getNote failed: ${response.status}`);
      return (await response.json()) as StoredNote;
    },

    /** Creates a to-do, the way the user would add one in the app. due is ms since the epoch. */
    async createTodo(title: string, parentId: string, due = 0): Promise<string> {
      const response = await fetch(url("/notes"), {
        method: "POST",
        body: JSON.stringify({ title, parent_id: parentId, is_todo: 1, todo_due: due }),
      });
      if (!response.ok) throw new Error(`createTodo failed: ${response.status}`);
      return ((await response.json()) as { id: string }).id;
    },

    /** Changes a note's body, like the user editing it in the app. */
    async editNote(id: string, body: string): Promise<void> {
      const response = await fetch(url(`/notes/${id}`), {
        method: "PUT",
        body: JSON.stringify({ body }),
      });
      if (!response.ok) throw new Error(`editNote failed: ${response.status}`);
    },

    /** Ticks a to-do off, like clicking its checkbox in the app. */
    async completeTodo(id: string): Promise<void> {
      const response = await fetch(url(`/notes/${id}`), {
        method: "PUT",
        body: JSON.stringify({ todo_completed: Date.now() }),
      });
      if (!response.ok) throw new Error(`completeTodo failed: ${response.status}`);
    },

    /** Titles of the notes in a folder (not in the trash), to count what got saved. */
    async noteTitles(folderId: string): Promise<string[]> {
      const response = await fetch(`${url(`/folders/${folderId}/notes`)}&fields=title&limit=100`);
      if (!response.ok) throw new Error(`noteTitles failed: ${response.status}`);
      return ((await response.json()) as { items: Array<{ title: string }> }).items.map(
        (n) => n.title
      );
    },

    /** Creates a tag, the way the user would add one in the app. */
    async createTag(title: string): Promise<string> {
      const response = await fetch(url("/tags"), { method: "POST", body: JSON.stringify({ title }) });
      if (!response.ok) throw new Error(`createTag failed: ${response.status}`);
      return ((await response.json()) as { id: string }).id;
    },

    /** Puts a tag on a note. */
    async tagNote(tagId: string, noteId: string): Promise<void> {
      const response = await fetch(url(`/tags/${tagId}/notes`), {
        method: "POST",
        body: JSON.stringify({ id: noteId }),
      });
      if (!response.ok) throw new Error(`tagNote failed: ${response.status}`);
    },

    /** The titles of a note's tags, A-Z, straight from Joplin. */
    async noteTags(noteId: string): Promise<string[]> {
      const response = await fetch(`${url(`/notes/${noteId}/tags`)}&fields=title&limit=100`);
      if (!response.ok) throw new Error(`noteTags failed: ${response.status}`);
      return ((await response.json()) as { items: Array<{ title: string }> }).items
        .map((t) => t.title)
        .sort();
    },

    /** The titles of all tags, A-Z, to check none were duplicated. */
    async tagTitles(): Promise<string[]> {
      const response = await fetch(`${url("/tags")}&fields=title&limit=100`);
      if (!response.ok) throw new Error(`tagTitles failed: ${response.status}`);
      return ((await response.json()) as { items: Array<{ title: string }> }).items
        .map((t) => t.title)
        .sort();
    },

    /** Moves the note to Joplin's trash. */
    async trashNote(id: string): Promise<void> {
      const response = await fetch(url(`/notes/${id}`), { method: "DELETE" });
      if (!response.ok) throw new Error(`trashNote failed: ${response.status}`);
    },

    /**
     * All folders straight from Joplin, to check what really got saved.
     * With includeTrash, folders in the trash are listed too.
     */
    async listFolders({ includeTrash = false } = {}): Promise<
      Array<{ id: string; title: string; parent_id: string }>
    > {
      const trash = includeTrash ? "&include_deleted=1" : "";
      const response = await fetch(`${url("/folders")}&fields=id,title,parent_id&limit=100${trash}`);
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

/** How the test plays the user when Maple Leaf asks a question. */
export type ElicitAnswer = ElicitResult;
export type OnElicit = (message: string) => ElicitAnswer | Promise<ElicitAnswer>;

/**
 * Starts Maple Leaf the way a harness does: as a child process over stdio,
 * with a real MCP client on the other end.
 *
 * Pass onElicit to make the client support elicitation (confirmation
 * prompts); it's called with each question and returns the "user's" answer.
 * Without it, the client behaves like a harness that can't show prompts.
 */
export async function connectMapleLeaf(
  // JOPLIN_TOKEN can be left out to test a harness config that forgot it.
  env: { JOPLIN_PORT: string; JOPLIN_TOKEN?: string; JOPLIN_TIMEOUT_MS?: string },
  { onElicit }: { onElicit?: OnElicit } = {}
) {
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [serverEntry],
    env: { ...getDefaultEnvironment(), ...env },
    stderr: "ignore",
  });
  const client = new Client(
    { name: "maple-leaf-e2e", version: "0.0.0" },
    { capabilities: onElicit ? { elicitation: { form: {} } } : {} }
  );
  if (onElicit) {
    client.setRequestHandler(ElicitRequestSchema, (request) => onElicit(request.params.message));
  }
  await client.connect(transport);
  return client;
}

/** The text of the first content block of a tool result. */
export function textOf(result: Awaited<ReturnType<Client["callTool"]>>): string {
  const [first] = result.content as Array<{ type: string; text: string }>;
  return first.text;
}
