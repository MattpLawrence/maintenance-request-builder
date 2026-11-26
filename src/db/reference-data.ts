import type { AppDatabase } from "./connection.ts";
import * as schema from "./schema.ts";

export function loadReferenceData(db: AppDatabase) {
  const buildings = db.select().from(schema.buildings).all();
  const areas = db.select().from(schema.areas).all();
  const assets = db.select().from(schema.assets).all();
  const categories = db.select().from(schema.categories).all();
  if (!areas.length || !categories.some((category) => category.id === "other-needs-triage")) {
    throw new Error("Reference data is incomplete. Run npm run db:migrate and npm run db:seed.");
  }
  return { buildings, areas, assets, categories };
}

export type ReferenceData = ReturnType<typeof loadReferenceData>;
