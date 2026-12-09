// What the tools say when Joplin can't be used: no token, a port where some
// other program answers, or a Joplin that never answers. None of these need
// a real Joplin, so instead of a container each test starts a tiny local
// server that misbehaves the way it wants. (A bad token and nothing on the
// port are covered in list-notebooks.test.ts.)

import http from "node:http";
import net from "node:net";
import type { AddressInfo } from "node:net";
import type { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { afterEach, describe, expect, it } from "vitest";
import { connectMapleLeaf, textOf } from "./helpers.js";

/** Things to shut down after each test, so a failure doesn't leak them. */
const cleanups: Array<() => Promise<unknown>> = [];
afterEach(async () => {
  while (cleanups.length) await cleanups.pop()!();
});

async function connect(env: Parameters<typeof connectMapleLeaf>[0]): Promise<Client> {
  const client = await connectMapleLeaf(env);
  cleanups.push(() => client.close());
  return client;
}

/** An HTTP server on a free port that answers every request the same way. */
async function startHttpServer(status: number, body: string): Promise<number> {
  const server = http.createServer((_request, response) => {
    response.writeHead(status, { "Content-Type": "text/html" }).end(body);
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  cleanups.push(() => new Promise((resolve) => server.close(resolve)));
  return (server.address() as AddressInfo).port;
}

/** A server that accepts connections and never says a word, like a hung Joplin. */
async function startSilentServer(): Promise<number> {
  const sockets = new Set<net.Socket>();
  const server = net.createServer((socket) => sockets.add(socket));
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  cleanups.push(() => {
    for (const socket of sockets) socket.destroy();
    return new Promise((resolve) => server.close(resolve));
  });
  return (server.address() as AddressInfo).port;
}

describe("connection problems", () => {
  it("starts without JOPLIN_TOKEN and explains how to set it", async () => {
    // Before, the server exited at start and the harness only showed "failed to connect".
    const client = await connect({ JOPLIN_PORT: "1" });

    const result = await client.callTool({ name: "list_notebooks", arguments: {} });

    expect(result.isError).toBe(true);
    expect(textOf(result)).toMatch(/JOPLIN_TOKEN is not set/);
    expect(textOf(result)).toMatch(/joplin config api\.token/);
  });

  it("says when the program on the port isn't Joplin", async () => {
    const port = await startHttpServer(200, "<!DOCTYPE html><html><body>Hi</body></html>");
    const client = await connect({ JOPLIN_PORT: String(port), JOPLIN_TOKEN: "any" });

    const result = await client.callTool({ name: "list_notebooks", arguments: {} });

    expect(result.isError).toBe(true);
    expect(textOf(result)).toMatch(/isn't Joplin's Data API/);
    expect(textOf(result)).toMatch(/JOPLIN_PORT/);
  });

  it("doesn't blame the token when another program answers 403", async () => {
    const port = await startHttpServer(403, "<h1>Forbidden</h1>");
    const client = await connect({ JOPLIN_PORT: String(port), JOPLIN_TOKEN: "any" });

    const result = await client.callTool({ name: "list_todos", arguments: {} });

    expect(result.isError).toBe(true);
    expect(textOf(result)).toMatch(/isn't Joplin's Data API/);
    expect(textOf(result)).not.toMatch(/rejected the token/);
  });

  it("gives up on a Joplin that never answers instead of hanging", async () => {
    const port = await startSilentServer();
    const client = await connect({
      JOPLIN_PORT: String(port),
      JOPLIN_TOKEN: "any",
      JOPLIN_TIMEOUT_MS: "500", // short, so the test doesn't wait the default 10 s
    });

    const started = Date.now();
    const result = await client.callTool({ name: "list_notebooks", arguments: {} });

    expect(result.isError).toBe(true);
    expect(textOf(result)).toMatch(/didn't answer within 0\.5 s/);
    expect(Date.now() - started).toBeLessThan(5_000);
  });
});
