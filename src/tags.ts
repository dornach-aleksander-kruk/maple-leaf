import type { JoplinTag } from "./interfaces/joplin-tag.js";
import type { Tag } from "./schemas/tag.js";
import { sameTitle } from "./titles.js";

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

/**
 * A tag name the way Joplin keeps it: trimmed and in lower case. Doing it
 * here too means "Kafka" and " kafka" find the existing "kafka" tag.
 */
export const normalizeTagName = (name: string) => name.trim().toLowerCase();

/** The given names normalized, without blanks and repeats, in the order given. */
export function uniqueTagNames(names: string[]): string[] {
  return [...new Set(names.map(normalizeTagName).filter((n) => n.length > 0))];
}

/** What tag_note has to do for each requested name. */
export interface TaggingPlan {
  /** Already on the note: nothing to do. */
  alreadyThere: string[];
  /** Tags that exist and only need putting on the note. */
  attach: JoplinTag[];
  /** Names no tag has yet: create the tag, then put it on the note. */
  create: string[];
}

/**
 * Sorts the requested names into what's on the note already, existing tags
 * to reuse and new tags to create. Existing tags are matched ignoring case,
 * so tagging never makes a second "kafka".
 */
export function planTagging(names: string[], allTags: JoplinTag[], noteTags: JoplinTag[]): TaggingPlan {
  const plan: TaggingPlan = { alreadyThere: [], attach: [], create: [] };
  for (const name of uniqueTagNames(names)) {
    const onNote = noteTags.find((t) => sameTitle(t.title, name));
    if (onNote) {
      plan.alreadyThere.push(onNote.title);
      continue;
    }
    const existing = allTags.find((t) => sameTitle(t.title, name));
    if (existing) plan.attach.push(existing);
    else plan.create.push(name);
  }
  return plan;
}

/** What untag_note has to do for each requested name. */
export interface UntaggingPlan {
  /** Tags on the note to take off. */
  remove: JoplinTag[];
  /** Requested names the note doesn't have: nothing to do. */
  notOnNote: string[];
}

/** Matches the requested names against the note's tags, ignoring case. */
export function planUntagging(names: string[], noteTags: JoplinTag[]): UntaggingPlan {
  const plan: UntaggingPlan = { remove: [], notOnNote: [] };
  for (const name of uniqueTagNames(names)) {
    const onNote = noteTags.find((t) => sameTitle(t.title, name));
    if (onNote) plan.remove.push(onNote);
    else plan.notOnNote.push(name);
  }
  return plan;
}

/** The tag with this name, ignoring case and surrounding spaces, if there is one. */
export function findTag(name: string, tags: JoplinTag[]): JoplinTag | undefined {
  const wanted = normalizeTagName(name);
  return tags.find((t) => sameTitle(t.title, wanted));
}
