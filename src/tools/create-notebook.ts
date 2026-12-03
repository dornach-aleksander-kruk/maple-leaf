import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { Folder } from "../interfaces/folder.js";
import type { JoplinClient } from "../joplin-client.js";
import { toNotebooks } from "../notebook-tree.js";
import { createNotebookInputSchema } from "../schemas/create-notebook-input.js";
import { notebookSchema, type Notebook } from "../schemas/notebook.js";

/** Titles that differ only in case or surrounding spaces count as the same notebook. */
const sameTitle = (a: string, b: string) =>
  a.trim().localeCompare(b.trim(), undefined, { sensitivity: "accent" }) === 0;

/**
 * Finds a notebook with the same title under the same parent, if there is one.
 * This keeps the model from creating "Backend" next to an existing "backend",
 * the way the course's issue tracker ended up with "bug" and "bugs".
 */
export function findSibling(folders: Folder[], title: string, parentId = ""): Folder | undefined {
  return folders.find((f) => f.parent_id === parentId && sameTitle(f.title, title));
}

/** The notebook with its full path, worked out from the whole folder list. */
function notebookWithPath(folders: Folder[], id: string): Notebook {
  const notebook = toNotebooks(folders).find((n) => n.id === id);
  if (!notebook) throw new Error(`Notebook ${id} not found`);
  return notebook;
}

const errorResult = (text: string) => ({
  content: [{ type: "text" as const, text }],
  isError: true,
});

export function registerCreateNotebook(server: McpServer, joplin: JoplinClient) {
  server.registerTool(
    "create_notebook",
    {
      title: "Create Notebook",
      description:
        "Create a new notebook in Joplin, at the top level or inside another notebook. " +
        "Only use this when no existing notebook fits: call list_notebooks first, " +
        "and prefer a sub-notebook of a related one (e.g. 'Kafka' inside 'Backend') " +
        "over a new top-level notebook. Tell the user what you created and where. " +
        "Won't create a duplicate: if a notebook with that title already exists in the " +
        "same place, it returns an error with the existing notebook's id.",
      inputSchema: createNotebookInputSchema,
      outputSchema: { notebook: notebookSchema },
      annotations: {
        readOnlyHint: false,
        destructiveHint: false, // only adds, never changes or removes anything
        idempotentHint: false,
        openWorldHint: false,
      },
    },
    async ({ title, parentId = "" }) => {
      try {
        const folders = await joplin.listFolders();

        if (parentId && !folders.some((f) => f.id === parentId)) {
          return errorResult(
            `No notebook with id ${parentId}. Call list_notebooks to get valid ids.`
          );
        }

        const existing = findSibling(folders, title, parentId);
        if (existing) {
          const { path } = notebookWithPath(folders, existing.id);
          return errorResult(
            `Notebook "${path}" already exists (id: ${existing.id}). Use it instead of creating a new one.`
          );
        }

        const created = await joplin.createFolder(title, parentId);
        const notebook = notebookWithPath([...folders, created], created.id);

        return {
          content: [
            { type: "text", text: `Created notebook "${notebook.path}" (id: ${notebook.id}).` },
          ],
          structuredContent: { notebook },
        };
      } catch (error) {
        return errorResult((error as Error).message);
      }
    }
  );
}
