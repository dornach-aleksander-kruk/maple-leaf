// What the server says about itself when a client connects. Needs no Joplin:
// the MCP handshake happens before any tool talks to it.

import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import { connectMapleLeaf } from "./helpers.js";

describe("server info", () => {
  it("reports the version from package.json", async () => {
    // It used to be hard-coded, and 1.0.0 nearly went out saying 0.1.0.
    const packageJson = JSON.parse(
      await readFile(new URL("../../package.json", import.meta.url), "utf8")
    ) as { name: string; version: string };
    const client = await connectMapleLeaf({ JOPLIN_PORT: "1", JOPLIN_TOKEN: "any" });

    try {
      expect(client.getServerVersion()).toMatchObject({
        name: packageJson.name,
        version: packageJson.version,
      });
    } finally {
      await client.close();
    }
  });
});
