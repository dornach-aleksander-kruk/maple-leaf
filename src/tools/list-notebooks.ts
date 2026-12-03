import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { Folder } from "../interfaces/folder.js";
import type { JoplinClient } from "../joplin-client.js";
import { notebookSchema, type Notebook } from "../schemas/notebook.js";

/**
 * Turns the flat folder list into notebooks with full paths, in tree order:
 * each parent is followed by its children, siblings sorted alphabetically.
 */
export function toNotebooks(folders: Folder[]): Notebook[] {
  const ids = new Set(folders.map((f) => f.id));
  const children = new Map<string, Folder[]>();
  for (const folder of folders) {
    // A parent we don't know (shouldn't happen) is treated as top level.
    const parent = ids.has(folder.parent_id) ? folder.parent_id : "";
    children.set(parent, [...(children.get(parent) ?? []), folder]);
  }

  const result: Notebook[] = [];
  const visit = (parentId: string, parentPath: string) => {
    const siblings = (children.get(parentId) ?? []).sort((a, b) =>
      a.title.localeCompare(b.title)
    );
    for (const folder of siblings) {
      const path = parentPath ? `${parentPath} / ${folder.title}` : folder.title;
      result.push({ id: folder.id, title: folder.title, path, parentId: parentId || null });
      visit(folder.id, path);
    }
  };
  visit("", "");
  return result;
}

/** Plain-text tree for the model to read, one notebook per line, indented by depth. */
export function formatTree(notebooks: Notebook[]): string {
  if (notebooks.length === 0) return "No notebooks yet.";
  const depthOf = new Map<string, number>();
  return notebooks
    .map((n) => {
      const depth = n.parentId ? (depthOf.get(n.parentId) ?? 0) + 1 : 0;
      depthOf.set(n.id, depth);
      return `${"  ".repeat(depth)}- ${n.title} (id: ${n.id})`;
    })
    .join("\n");
}

export function registerListNotebooks(server: McpServer, joplin: JoplinClient) {
  server.registerTool(
    "list_notebooks",
    {
      title: "List Notebooks",
      // The description is what the model reads to decide when to call the tool,
      // so it says *why* to use it, not just what it returns.
      description:
        "List all notebooks in Joplin as a tree, with their ids and full paths. " +
        "Call this before saving a note to pick the notebook that fits the topic best " +
        "(e.g. a note about REST APIs fits 'Backend' better than 'Linux'). " +
        "Tell the user which notebook you picked and why.",
      inputSchema: {},
      outputSchema: { notebooks: z.array(notebookSchema) },
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async () => {
      try {
        const notebooks = toNotebooks(await joplin.listFolders());
        return {
          content: [{ type: "text", text: formatTree(notebooks) }],
          structuredContent: { notebooks },
        };
      } catch (error) {
        // isError tells the model the call failed, so it can explain or retry
        // instead of treating the message as a list of notebooks.
        return {
          content: [{ type: "text", text: (error as Error).message }],
          isError: true,
        };
      }
    }
  );
}
