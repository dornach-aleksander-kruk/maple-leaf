import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";

// Asks the *user* (not the model) a yes/no question, using MCP elicitation:
// the server sends the question to the harness, which shows it to the user
// and sends back their answer. The model never sees the prompt and can't
// answer it, so "the user told me to delete it" isn't enough on its own.

/** How long to wait for the user before giving up (and not deleting). */
const ANSWER_TIMEOUT_MS = 10 * 60 * 1000;

/** True when the connected harness can show confirmation prompts. */
export function canConfirm(server: McpServer): boolean {
  return Boolean(server.server.getClientCapabilities()?.elicitation);
}

/**
 * Shows the question with a "confirm" checkbox. Only an accepted answer with
 * the box ticked counts as yes; declining, cancelling, timing out or any
 * error count as no.
 */
export async function confirm(server: McpServer, message: string, label: string): Promise<boolean> {
  try {
    const result = await server.server.elicitInput(
      {
        message,
        requestedSchema: {
          type: "object",
          properties: {
            confirm: { type: "boolean", title: label, default: false },
          },
          required: ["confirm"],
        },
      },
      { timeout: ANSWER_TIMEOUT_MS }
    );
    return result.action === "accept" && result.content?.confirm === true;
  } catch {
    return false;
  }
}
