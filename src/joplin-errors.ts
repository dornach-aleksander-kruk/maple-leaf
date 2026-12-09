// What went wrong between Maple Leaf and Joplin, in words the user can act
// on. The tools pass these messages on to the model as isError results, so
// each one says what to check, not just what failed.

import { DATA_API_HELP, TOKEN_HELP } from "./constants.js";
import type { ParsedBody } from "./interfaces/parsed-body.js";

export const missingTokenMessage = () => `JOPLIN_TOKEN is not set. ${TOKEN_HELP}`;

export const badTokenMessage = () => `Joplin rejected the token (403). Check JOPLIN_TOKEN. ${TOKEN_HELP}`;

export const unreachableMessage = (baseUrl: string) =>
  `Can't reach Joplin at ${baseUrl}. ${DATA_API_HELP}`;

export const timeoutMessage = (baseUrl: string, timeoutMs: number) =>
  `Joplin at ${baseUrl} didn't answer within ${timeoutMs / 1000} s. ` +
  "It may still be starting or be busy; try again in a moment. " +
  "If it keeps happening, restart Joplin or raise JOPLIN_TIMEOUT_MS.";

export const notJoplinMessage = (baseUrl: string) =>
  `Something answered at ${baseUrl}, but it isn't Joplin's Data API. ` +
  "Check JOPLIN_PORT: another program may be using that port.";

/** Sorts a Data API response body into the cases in ParsedBody. */
export function parseBody(text: string): ParsedBody {
  // DELETE answers with an empty body.
  if (text === "") return { kind: "empty" };
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return { kind: "not-joplin" };
  }
  if (typeof value === "object" && value !== null && "error" in value) {
    const error = (value as { error: unknown }).error;
    if (typeof error === "string") return { kind: "joplin-error", message: firstLine(error) };
  }
  return { kind: "json", value };
}

/**
 * Joplin's error text is a message followed by a blank line and a server
 * stack trace. The trace means nothing to the user or the model, so keep
 * only the message, without the trailing colon Joplin puts before the trace.
 */
function firstLine(error: string): string {
  return error.split("\n")[0].trim().replace(/:$/, "");
}

/**
 * JOPLIN_TIMEOUT_MS as a number of milliseconds, or undefined when it's not
 * a positive whole number (the caller then falls back to the default).
 */
export function parseTimeout(value: string | undefined): number | undefined {
  if (value === undefined || !/^\d+$/.test(value.trim())) return undefined;
  const ms = Number(value);
  return ms > 0 ? ms : undefined;
}
