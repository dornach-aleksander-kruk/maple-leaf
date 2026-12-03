// A tiny client for the Joplin Data API.
// Docs: https://joplinapp.org/help/api/references/rest_api/
//
// The Data API runs inside the Joplin app (desktop: Web Clipper service,
// terminal: `joplin server start`) on localhost:41184 by default.
// Every request needs the authorization token passed as `?token=...`.

import type { Folder } from "./interfaces/folder.js";
import type { JoplinConfig } from "./interfaces/joplin-config.js";
import type { Page } from "./interfaces/page.js";

/** Reads the config from environment variables set in the harness's MCP config. */
export function configFromEnv(): JoplinConfig {
  const token = process.env.JOPLIN_TOKEN;
  if (!token) {
    throw new Error(
      "JOPLIN_TOKEN is not set. Get it from Joplin (desktop: Tools → Options → Web Clipper, " +
        "terminal: `joplin config api.token`) and add it to the MCP server's env."
    );
  }
  const port = process.env.JOPLIN_PORT ?? "41184";
  return { baseUrl: `http://localhost:${port}`, token };
}

export class JoplinClient {
  constructor(private readonly config: JoplinConfig) {}

  /** GET a single resource and parse its JSON. */
  private async get<T>(path: string, query: Record<string, string> = {}): Promise<T> {
    const url = new URL(path, this.config.baseUrl);
    url.search = new URLSearchParams({ ...query, token: this.config.token }).toString();

    let response: Response;
    try {
      response = await fetch(url);
    } catch {
      // fetch only throws on network errors, e.g. nothing listening on the port.
      throw new Error(
        `Can't reach Joplin at ${this.config.baseUrl}. Is Joplin running with the Data API enabled?`
      );
    }

    if (response.status === 403) {
      throw new Error("Joplin rejected the token (403). Check JOPLIN_TOKEN.");
    }
    if (!response.ok) {
      throw new Error(`Joplin API error ${response.status}: ${await response.text()}`);
    }
    return (await response.json()) as T;
  }

  /** GET every page of a list endpoint and return all items together. */
  private async getAll<T>(path: string, query: Record<string, string> = {}): Promise<T[]> {
    const items: T[] = [];
    for (let page = 1; ; page++) {
      const result = await this.get<Page<T>>(path, { ...query, page: String(page), limit: "100" });
      items.push(...result.items);
      if (!result.has_more) return items;
    }
  }

  /** All notebooks ("folders" in the API), flat. */
  listFolders(): Promise<Folder[]> {
    return this.getAll<Folder>("/folders", { fields: "id,title,parent_id" });
  }
}
