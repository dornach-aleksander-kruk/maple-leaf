/**
 * The result of editing a note's body in memory: the new body, or why the
 * edit can't be done (said so the model can fix its call).
 */
export type BodyEdit = { body: string } | { error: string };
