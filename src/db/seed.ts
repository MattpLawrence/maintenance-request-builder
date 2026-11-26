import { openDatabase } from "./connection.ts";
import { seedReferenceData, siteName } from "./seed-data.ts";

const { db, sqlite } = openDatabase();
try {
  seedReferenceData(db);
  console.log(`Seeded reference data for ${siteName}. Existing requests were not changed.`);
} finally {
  sqlite.close();
}
