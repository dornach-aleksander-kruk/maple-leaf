/** Where to find the Joplin Data API and how to authorize with it. */
export interface JoplinConfig {
  baseUrl: string;
  /**
   * Missing when JOPLIN_TOKEN isn't set. The server still starts, so the
   * tools can tell the user how to fix it instead of the harness showing
   * only "failed to connect".
   */
  token: string | undefined;
  /** How long one request to Joplin may take before we give up on it. */
  timeoutMs: number;
}
