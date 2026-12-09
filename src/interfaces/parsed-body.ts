/**
 * What a Data API response body means, judged by its shape. Joplin always
 * answers with JSON, and its errors look like {"error": "..."}. Anything
 * else (an HTML page, plain text) came from some other program on the port.
 */
export type ParsedBody =
  | { kind: "empty" }
  | { kind: "json"; value: unknown }
  | { kind: "joplin-error"; message: string }
  | { kind: "not-joplin" };
