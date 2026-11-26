import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import { expect, it } from "vitest";
import { openDatabase } from "./connection.ts";

it("migrates a fresh SQLite file with tables and enforced foreign keys", () => {
  const directory = mkdtempSync(join(tmpdir(), "workorders-migration-"));
  const { db, sqlite } = openDatabase(join(directory, "fresh.sqlite"));
  try {
    migrate(db, { migrationsFolder: "drizzle" });
    const tables = sqlite.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all();
    expect(tables).toEqual(expect.arrayContaining(
      ["buildings", "areas", "assets", "categories", "requests"].map((name) => ({ name })),
    ));
    expect(() => sqlite.prepare(
      "INSERT INTO areas VALUES ('unknown', 'missing-building', 'Unknown', '[]')",
    ).run()).toThrow(/FOREIGN KEY/);
  } finally {
    sqlite.close();
    rmSync(directory, { recursive: true });
  }
});
