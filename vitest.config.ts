import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

// Make .env.local available to tests (integration tests need API keys).
try {
  process.loadEnvFile(".env.local");
} catch {
  // no local env file — fine for unit-only runs
}

export default defineConfig({
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
});

