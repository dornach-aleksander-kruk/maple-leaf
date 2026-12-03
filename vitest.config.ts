import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    projects: [
      {
        // Fast, no Joplin needed.
        test: { name: "unit", include: ["test/unit/**/*.test.ts"] },
      },
      {
        // Real Joplin in Docker, real MCP client talking to dist/index.js.
        test: {
          name: "e2e",
          include: ["test/e2e/**/*.test.ts"],
          testTimeout: 30_000,
          // The first run builds the Joplin image, which takes a while.
          hookTimeout: 300_000,
        },
      },
    ],
  },
});
