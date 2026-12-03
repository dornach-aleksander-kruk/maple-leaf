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

  /** Sends a request to the Data API and parses the JSON response. */
  private async request<T>(
    method: "GET" | "POST" | "DELETE",
    path: string,
    { query = {}, body }: { query?: Record<string, string>; body?: unknown } = {}
  ): Promise<T> {
    const url = new URL(path, this.config.baseUrl);
    url.search = new URLSearchParams({ ...query, token: this.config.token }).toString();

    let response: Response;
    try {
      response = await fetch(url, {
        method,
        body: body === undefined ? undefined : JSON.stringify(body),
      });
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
    // DELETE answers with an empty body.
    const text = await response.text();
    return (text ? JSON.parse(text) : undefined) as T;
  }

  /** GET every page of a list endpoint and return all items together. */
  private async getAll<T>(path: string, query: Record<string, string> = {}): Promise<T[]> {
    const items: T[] = [];
    for (let page = 1; ; page++) {
      const result = await this.request<Page<T>>("GET", path, {
        query: { ...query, page: String(page), limit: "100" },
      });
      items.push(...result.items);
      if (!result.has_more) return items;
    }
  }

  /** All notebooks ("folders" in the API), flat. */
  listFolders(): Promise<Folder[]> {
    return this.getAll<Folder>("/folders", { fields: "id,title,parent_id" });
  }

  /** Creates a notebook. An empty parentId makes it top level. */
  async createFolder(title: string, parentId = ""): Promise<Folder> {
    const created = await this.request<Folder>("POST", "/folders", {
      body: { title, parent_id: parentId },
    });
    // The API echoes back many more fields; keep only the ones we use.
    return { id: created.id, title: created.title, parent_id: created.parent_id };
  }

  /** How many notes are directly in a notebook (not in its sub-notebooks, not in the trash). */
  async countNotes(folderId: string): Promise<number> {
    const notes = await this.getAll<{ id: string }>(`/folders/${folderId}/notes`, { fields: "id" });
    return notes.length;
  }

  /**
   * Moves a notebook to Joplin's trash, together with its sub-notebooks and
   * notes. Nothing is deleted for good: it can be restored from the trash.
   */
  async trashFolder(id: string): Promise<void> {
    await this.request<void>("DELETE", `/folders/${id}`);
  }
}
