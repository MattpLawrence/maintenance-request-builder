import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import { eq } from "drizzle-orm";
import { expect, it } from "vitest";
import { openDatabase } from "./connection.ts";
import { seedReferenceData } from "./seed-data.ts";
import { loadReferenceData } from "./reference-data.ts";
import * as schema from "./schema.ts";

it("seeds the intended reference dataset without duplicate rows on repeat runs", () => {
  const { db, sqlite } = openDatabase(":memory:");
  try {
    migrate(db, { migrationsFolder: "drizzle" });
    seedReferenceData(db);
    seedReferenceData(db);
    expect(db.select().from(schema.buildings).all()).toHaveLength(4);
    expect(db.select().from(schema.areas).all()).toHaveLength(20);
    expect(db.select().from(schema.assets).all()).toHaveLength(60);
    expect(db.select().from(schema.categories).all()).toHaveLength(8);
    expect(db.select().from(schema.requests).all()).toHaveLength(0);
  } finally {
    sqlite.close();
  }
});

it("loads grounded reference data with distinct IDs and deliberately repeated area names", () => {
  const { db, sqlite } = openDatabase(":memory:");
  try {
    migrate(db, { migrationsFolder: "drizzle" });
    expect(() => loadReferenceData(db)).toThrow("npm run db:seed");
    seedReferenceData(db);
    const reference = loadReferenceData(db);
    for (const rows of [reference.buildings, reference.areas, reference.assets, reference.categories]) {
      expect(new Set(rows.map((row) => row.id)).size).toBe(rows.length);
    }
    for (const asset of reference.assets) {
      expect(reference.areas.some((area) => area.id === asset.areaId)).toBe(true);
    }
    expect(reference.categories.some((category) => category.id === "other-needs-triage")).toBe(true);
    expect(reference.areas.some((area) => reference.areas.some(
      (other) => other.name === area.name && other.buildingId !== area.buildingId,
    ))).toBe(true);
  } finally {
    sqlite.close();
  }
});

it("refreshes location aliases in an existing database without changing saved requests", () => {
  const { db, sqlite } = openDatabase(":memory:");
  try {
    migrate(db, { migrationsFolder: "drizzle" });
    seedReferenceData(db);
    db.update(schema.areas).set({ aliases: [] }).where(eq(schema.areas.buildingId, "bldg-c")).run();
    const saved = db.insert(schema.requests).values({
      description: "Synthetic saved issue", areaId: "area-c-main", categoryId: "other-needs-triage",
      reporterName: "Synthetic Reporter", reporterEmail: "demo@example.com",
    }).returning().get();
    seedReferenceData(db);
    const reference = loadReferenceData(db);
    expect(reference.areas.find((area) => area.id === "area-c-main")?.aliases)
      .toEqual(expect.arrayContaining(["Build C", "Bldg C"]));
    expect(reference.areas.find((area) => area.id === "area-c-restroom")?.aliases)
      .toEqual(expect.arrayContaining(["bathroom", "washroom"]));
    expect(db.select().from(schema.requests).all()).toEqual([saved]);
  } finally {
    sqlite.close();
  }
});
