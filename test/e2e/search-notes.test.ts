import type { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { connectMapleLeaf, startJoplin, TEST_TOKEN, textOf } from "./helpers.js";

// Joplin searches an index that catches up with new notes 10-20 seconds
// after they're saved. So all notes are seeded once, up front, and the
// tests start only when the index has all of them.

let joplin: Awaited<ReturnType<typeof startJoplin>>;
let client: Client;
const ids: Record<string, string> = {};

type Found = {
  id: string;
  title: string;
  notebookId: string;
  notebookPath: string;
  updatedTime: string;
  excerpt?: string;
};
type Result = { notes: Found[]; hasMore: boolean };

const searchNotes = (args: { query?: string; notebookId?: string; limit?: number }) =>
  client.callTool({ name: "search_notes", arguments: args });
const resultOf = (r: Awaited<ReturnType<typeof searchNotes>>) => r.structuredContent as Result;
const titlesOf = (r: Awaited<ReturnType<typeof searchNotes>>) =>
  resultOf(r).notes.map((n) => n.title).sort();

beforeAll(async () => {
  joplin = await startJoplin();
  client = await connectMapleLeaf({ JOPLIN_PORT: String(joplin.port), JOPLIN_TOKEN: TEST_TOKEN });

  ids.backend = await joplin.api.createFolder("Backend");
  ids.kafka = await joplin.api.createFolder("Kafka", ids.backend);
  ids.linux = await joplin.api.createFolder("Linux");

  ids.topics = await joplin.api.createNote(
    "Kafka topics",
    ids.kafka,
    "A topic is split into partitions. Consumer groups share the partitions."
  );
  ids.offsets = await joplin.api.createNote(
    "Offsets",
    ids.kafka,
    "Each consumer commits offsets so it can resume after a restart. Kafka keeps them."
  );
  ids.rest = await joplin.api.createNote("REST APIs", ids.backend, "Resources, verbs, status codes.");
  ids.systemd = await joplin.api.createNote(
    "systemd units",
    ids.linux,
    "Restart a service with systemctl. Not about kafka at all, just a mention."
  );
  // "kafka" only in the body, many times: a body match Joplin may rank high.
  ids.streaming = await joplin.api.createNote(
    "Streaming platforms",
    ids.linux,
    "kafka vs pulsar. kafka clusters, kafka connect, kafka streams, kafka on kubernetes."
  );
  await joplin.api.trashNote(
    await joplin.api.createNote("Old kafka notes", ids.kafka, "kafka kafka kafka")
  );

  // Between them, these two searches find all five live notes once the
  // index has caught up.
  await vi.waitFor(
    async () => {
      expect(resultOf(await searchNotes({ query: "kafka" })).notes).toHaveLength(4);
      expect(resultOf(await searchNotes({ query: "verbs" })).notes).toHaveLength(1);
    },
    { timeout: 90_000, interval: 2_000 }
  );
}, 300_000);

afterAll(async () => {
  await client?.close();
  await joplin?.container.stop();
});

it("offers search_notes as a read-only tool", async () => {
  const { tools } = await client.listTools();
  const tool = tools.find((t) => t.name === "search_notes");

  expect(tool).toBeDefined();
  expect(tool?.annotations?.readOnlyHint).toBe(true);
  expect(tool?.inputSchema.required ?? []).toEqual([]);
});

describe("searching everywhere", () => {
  it("finds notes by words in the title or body, but not in the trash", async () => {
    const result = await searchNotes({ query: "kafka" });

    expect(result.isError).toBeFalsy();
    expect(titlesOf(result)).toEqual([
      "Kafka topics",
      "Offsets",
      "Streaming platforms",
      "systemd units",
    ]);
    expect(resultOf(result).hasMore).toBe(false);
  });

  it("puts notes with the word in the title first", async () => {
    const result = await searchNotes({ query: "kafka" });

    expect(resultOf(result).notes[0].title).toBe("Kafka topics");
  });

  it("starts the excerpt at the beginning when the title matched", async () => {
    const result = await searchNotes({ query: "partitions" });
    const topics = resultOf(result).notes.find((n) => n.id === ids.topics);

    expect(topics?.excerpt).toMatch(/^A topic is split/);
  });

  it("returns each note with its notebook path and an excerpt around the match", async () => {
    const result = await searchNotes({ query: '"consumer groups"' });

    expect(resultOf(result).notes).toEqual([
      {
        id: ids.topics,
        title: "Kafka topics",
        notebookId: ids.kafka,
        notebookPath: "Backend / Kafka",
        updatedTime: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T/),
        excerpt: "A topic is split into partitions. Consumer groups share the partitions.",
      },
    ]);
    expect(textOf(result)).toMatch(
      new RegExp(`^Found 1 note for "\\"consumer groups\\"":\\n- Kafka topics \\(id: ${ids.topics}\\) in Backend / Kafka`)
    );
  });

  it("supports prefix searches", async () => {
    expect(titlesOf(await searchNotes({ query: "restar*" }))).toEqual(["Offsets", "systemd units"]);
  });

  it("says when nothing matches", async () => {
    const result = await searchNotes({ query: "postgres" });

    expect(result.isError).toBeFalsy();
    expect(textOf(result)).toBe(`No notes found for "postgres".`);
    expect(resultOf(result)).toEqual({ notes: [], hasMore: false });
  });

  it("returns at most limit notes and says there are more", async () => {
    const result = await searchNotes({ query: "kafka", limit: 2 });

    expect(resultOf(result).notes).toHaveLength(2);
    expect(resultOf(result).hasMore).toBe(true);
    expect(textOf(result)).toMatch(/There are more matches/);
  });
});

describe("inside a notebook", () => {
  it("searches the notebook and its sub-notebooks only", async () => {
    const result = await searchNotes({ query: "kafka", notebookId: ids.backend });

    expect(titlesOf(result)).toEqual(["Kafka topics", "Offsets"]); // not systemd units
  });

  it("lists the notes in it, newest first, without a query", async () => {
    const result = await searchNotes({ notebookId: ids.backend });

    expect(result.isError).toBeFalsy();
    const notes = resultOf(result).notes;
    expect(notes.map((n) => n.title).sort()).toEqual(["Kafka topics", "Offsets", "REST APIs"]);
    const times = notes.map((n) => n.updatedTime);
    expect(times).toEqual([...times].sort().reverse());
  });

  it("lists titles only, without excerpts", async () => {
    const result = await searchNotes({ notebookId: ids.backend });

    expect(resultOf(result).notes.every((n) => n.excerpt === undefined)).toBe(true);
    expect(textOf(result)).not.toMatch(/Partitions|Resources/);
  });

  it("lists an empty notebook as empty", async () => {
    const id = await joplin.api.createFolder("Empty");

    expect(textOf(await searchNotes({ notebookId: id }))).toBe("No notes found in this notebook.");
  });
});

describe("when something is wrong", () => {
  it("asks for a query or a notebook", async () => {
    const result = await searchNotes({});

    expect(result.isError).toBe(true);
    expect(textOf(result)).toBe("Give a query, a notebookId, or both.");
  });

  it("rejects a notebook id that doesn't exist", async () => {
    const result = await searchNotes({ query: "kafka", notebookId: "does-not-exist" });

    expect(result.isError).toBe(true);
    expect(textOf(result)).toMatch(/No notebook with id does-not-exist/);
  });

  it("reports Joplin not running as an error", async () => {
    const offlineClient = await connectMapleLeaf({ JOPLIN_PORT: "1", JOPLIN_TOKEN: TEST_TOKEN });
    try {
      const result = await offlineClient.callTool({ name: "search_notes", arguments: { query: "x" } });

      expect(result.isError).toBe(true);
      expect(textOf(result)).toMatch(/Can't reach Joplin/);
    } finally {
      await offlineClient.close();
    }
  });
});
