import type { JoplinTag } from "./interfaces/joplin-tag.js";
import type { Tag } from "./schemas/tag.js";

/**
 * Tags with how many notes each has, sorted A-Z so the model (and the user
 * reading along) can scan the list. `counts` maps a tag id to its note
 * count; a tag missing from it has no notes.
 */
export function toTags(tags: JoplinTag[], counts: Map<string, number>): Tag[] {
  return tags
    .map((t) => ({ id: t.id, title: t.title, noteCount: counts.get(t.id) ?? 0 }))
    .sort((a, b) => a.title.localeCompare(b.title));
}
