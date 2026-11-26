import { openDatabase } from "../../../db/connection.ts";
import { loadReferenceData } from "../../../db/reference-data.ts";
import { referenceDataSchema } from "../../../lib/contracts.ts";

export const runtime = "nodejs";

export async function GET() {
  const { db, sqlite } = openDatabase();
  try {
    return Response.json(referenceDataSchema.parse(loadReferenceData(db)));
  } finally {
    sqlite.close();
  }
}
