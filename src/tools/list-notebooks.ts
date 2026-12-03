import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { JoplinClient } from "../joplin-client.js";
import { toNotebooks } from "../notebook-tree.js";
import { notebookSchema, type Notebook } from "../schemas/notebook.js";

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
        "Tell the user which notebook you picked and why. " +
        "If nothing fits, use create_notebook.",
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
