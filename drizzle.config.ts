import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { defineConfig } from "drizzle-kit";
import { loadConfig } from "./src/lib/config.ts";

const path = loadConfig().DATABASE_PATH;
if (path !== ":memory:") mkdirSync(dirname(path), { recursive: true });

export default defineConfig({
  schema: "./src/db/schema.ts",
  out: "./drizzle",
  dialect: "sqlite",
  dbCredentials: { url: `file:${path}` },
});
