import { defineConfig } from "vitest/config";
import path from "node:path";

// Master Blueprint Step 2 (26 Dec 2026): automated tests run before every
// build ("npm run build" runs them first), so a failing test blocks a deploy.
export default defineConfig({
  test: { include: ["tests/**/*.test.ts"], environment: "node" },
  resolve: { alias: { "@": path.resolve(__dirname, "src") } },
});
