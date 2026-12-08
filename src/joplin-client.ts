// A tiny client for the Joplin Data API.
// Docs: https://joplinapp.org/help/api/references/rest_api/
//
// The Data API runs inside the Joplin app (desktop: Web Clipper service,
// terminal: `joplin server start`) on localhost:41184 by default.
// Every request needs the authorization token passed as `?token=...`.

import { NOTE_FIELDS, TODO_FIELDS, TRASH_NOTE_FIELDS } from "./constants.js";
import type { Folder } from "./interfaces/folder.js";
import type { JoplinConfig } from "./interfaces/joplin-config.js";
import type { JoplinNote } from "./interfaces/joplin-note.js";
import type { JoplinTag } from "./interfaces/joplin-tag.js";
import type { NoteChanges } from "./interfaces/note-changes.js";
import type { Page } from "./interfaces/page.js";
import type { TodoChanges } from "./interfaces/todo-changes.js";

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

/** A non-OK answer from the Data API, with its status so callers can react to e.g. 404. */
export class JoplinApiError extends Error {
  constructor(
    readonly status: number,
    message: string
  ) {
    super(message);
    this.name = "JoplinApiError";
  }
}

export class JoplinClient {
  constructor(private readonly config: JoplinConfig) {}

  /** Sends a request to the Data API and parses the JSON response. */
  private async request<T>(
    method: "GET" | "POST" | "PUT" | "DELETE",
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
      throw new JoplinApiError(403, "Joplin rejected the token (403). Check JOPLIN_TOKEN.");
    }
    if (!response.ok) {
      throw new JoplinApiError(
        response.status,
        `Joplin API error ${response.status}: ${await response.text()}`
      );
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

  /**
   * Everything needed to show the trash: all notebooks and notes, those in
   * the trash included (`include_deleted`), with deleted_time set on the
   * trashed ones. Notebooks that aren't trashed come along too, so the
   * trashed items' original paths can be worked out.
   */
  async listWithTrash(): Promise<{ folders: Folder[]; notes: JoplinNote[] }> {
    const [folders, notes] = await Promise.all([
      this.getAll<Folder>("/folders", {
        fields: "id,title,parent_id,deleted_time",
        include_deleted: "1",
      }),
      this.getAll<JoplinNote>("/notes", { fields: TRASH_NOTE_FIELDS, include_deleted: "1" }),
    ]);
    return { folders, notes };
  }

  /** All tags. */
  listTags(): Promise<JoplinTag[]> {
    return this.getAll<JoplinTag>("/tags", { fields: "id,title" });
  }

  /**
   * How many notes (to-dos included) have a tag. Joplin leaves notes in the
   * trash out of this list (even with include_deleted), though they keep
   * their tags; deleted_time is still checked in case a version doesn't.
   */
  async countTaggedNotes(tagId: string): Promise<number> {
    const notes = await this.getAll<{ id: string; deleted_time?: number }>(`/tags/${tagId}/notes`, {
      fields: "id,deleted_time",
    });
    return notes.filter((n) => !n.deleted_time).length;
  }

  /** The tags on one note. */
  listNoteTags(noteId: string): Promise<JoplinTag[]> {
    return this.getAll<JoplinTag>(`/notes/${noteId}/tags`, { fields: "id,title" });
  }

  /** Creates a tag that isn't on any note yet. */
  async createTag(title: string): Promise<JoplinTag> {
    const created = await this.request<JoplinTag>("POST", "/tags", { body: { title } });
    return { id: created.id, title: created.title };
  }

  /** Puts a tag on a note. */
  async addTagToNote(tagId: string, noteId: string): Promise<void> {
    await this.request<unknown>("POST", `/tags/${tagId}/notes`, { body: { id: noteId } });
  }

  /** Takes a tag off a note. The tag itself stays, even if no note has it any more. */
  async removeTagFromNote(tagId: string, noteId: string): Promise<void> {
    await this.request<void>("DELETE", `/tags/${tagId}/notes/${noteId}`);
  }

  /**
   * Deletes a tag FOR GOOD: Joplin has no trash for tags. Every note loses
   * it, so delete_tag only calls this for a tag no note has.
   */
  async deleteTag(id: string): Promise<void> {
    await this.request<void>("DELETE", `/tags/${id}`);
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

  /** The notes directly in a notebook (not in its sub-notebooks, not in the trash). */
  listNotes(folderId: string): Promise<JoplinNote[]> {
    return this.getAll<JoplinNote>(`/folders/${folderId}/notes`, { fields: NOTE_FIELDS });
  }

  /**
   * All to-dos, in every notebook, not in the trash. The API can't filter
   * notes by type, so this fetches every note (without the body, to keep it
   * light) and keeps the to-dos.
   */
  async listTodos(): Promise<JoplinNote[]> {
    const notes = await this.getAll<JoplinNote>("/notes", { fields: TODO_FIELDS });
    return notes.filter((n) => n.is_todo && !n.deleted_time);
  }

  /**
   * A note by id, or undefined if there's no such note or it's in the trash.
   * (Joplin still returns trashed notes here, with deleted_time set; to the
   * tools they're gone.)
   */
  async getNote(id: string): Promise<JoplinNote | undefined> {
    try {
      const note = await this.request<JoplinNote>("GET", `/notes/${id}`, {
        query: { fields: `${NOTE_FIELDS},deleted_time` },
      });
      return note.deleted_time ? undefined : note;
    } catch (error) {
      if (error instanceof JoplinApiError && error.status === 404) return undefined;
      throw error;
    }
  }

  /**
   * Moves a note to another notebook. Joplin doesn't check that the notebook
   * exists (the note would just disappear from view), so callers must.
   */
  async moveNote(id: string, parentId: string): Promise<JoplinNote> {
    const updated = await this.request<JoplinNote>("PUT", `/notes/${id}`, {
      body: { parent_id: parentId },
    });
    return {
      id: updated.id,
      title: updated.title,
      parent_id: updated.parent_id,
      updated_time: updated.updated_time,
    };
  }

  /** Creates a note with a Markdown body in the given notebook. */
  async createNote(title: string, body: string, parentId: string): Promise<JoplinNote> {
    const created = await this.request<JoplinNote>("POST", "/notes", {
      body: { title, body, parent_id: parentId },
    });
    // The API echoes back many more fields; keep only the ones we use.
    return {
      id: created.id,
      title: created.title,
      parent_id: created.parent_id,
      updated_time: created.updated_time,
    };
  }

  /**
   * Creates a to-do: in Joplin that's a note with is_todo set, shown with a
   * checkbox. With a due time (milliseconds since the epoch) Joplin also
   * shows a reminder when it's due.
   */
  async createTodo(
    title: string,
    body: string,
    parentId: string,
    dueTime?: number
  ): Promise<JoplinNote> {
    const created = await this.request<JoplinNote>("POST", "/notes", {
      body: { title, body, parent_id: parentId, is_todo: 1, todo_due: dueTime ?? 0 },
    });
    return {
      id: created.id,
      title: created.title,
      parent_id: created.parent_id,
      updated_time: created.updated_time,
      is_todo: created.is_todo,
      todo_due: created.todo_due,
      todo_completed: created.todo_completed,
    };
  }

  /**
   * Changes a note's title or body; fields left out stay as they are.
   * Returns the note as saved, read back so the answer shows what Joplin stored.
   */
  async updateNote(id: string, changes: NoteChanges): Promise<JoplinNote> {
    await this.request<JoplinNote>("PUT", `/notes/${id}`, { body: changes });
    const saved = await this.getNote(id);
    if (!saved) throw new Error(`Note ${id} disappeared while it was being updated.`);
    return saved;
  }

  /**
   * Changes a to-do's title, due time or done state; fields left out stay as
   * they are. Returns the to-do as saved, read back so the answer shows what
   * Joplin really stored.
   */
  async updateTodo(id: string, changes: TodoChanges): Promise<JoplinNote> {
    await this.request<JoplinNote>("PUT", `/notes/${id}`, { body: changes });
    const saved = await this.getNote(id);
    if (!saved) throw new Error(`To-do ${id} disappeared while it was being updated.`);
    return saved;
  }

  /**
   * One page of notes matching a Joplin search query. Notes in the trash
   * aren't included. Joplin searches its own index, which catches up with
   * changes a few seconds after they happen, so a note saved just now may
   * not be found yet.
   */
  searchNotes(query: string, page = 1, limit = 100): Promise<Page<JoplinNote>> {
    return this.request<Page<JoplinNote>>("GET", "/search", {
      query: { query, type: "note", fields: NOTE_FIELDS, page: String(page), limit: String(limit) },
    });
  }

  /**
   * Takes a note out of the trash. The API has no restore endpoint; clearing
   * deleted_time is what does it. Joplin doesn't check that the notebook is
   * out of the trash, so callers must.
   */
  async restoreNote(id: string): Promise<void> {
    await this.request<unknown>("PUT", `/notes/${id}`, { body: { deleted_time: 0 } });
  }

  /** Takes one notebook out of the trash. Its notes and sub-notebooks stay there. */
  async restoreFolder(id: string): Promise<void> {
    await this.request<unknown>("PUT", `/folders/${id}`, { body: { deleted_time: 0 } });
  }

  /** Moves a note to Joplin's trash. Nothing is deleted for good: it can be restored. */
  async trashNote(id: string): Promise<void> {
    await this.request<void>("DELETE", `/notes/${id}`);
  }

  /**
   * Moves a notebook to Joplin's trash, together with its sub-notebooks and
   * notes. Nothing is deleted for good: it can be restored from the trash.
   */
  async trashFolder(id: string): Promise<void> {
    await this.request<void>("DELETE", `/folders/${id}`);
  }
}
