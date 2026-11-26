import { desc, eq } from "drizzle-orm";
import type { AppDatabase } from "./connection.ts";
import { requests } from "./schema.ts";
import { storedRequestSchema, type Submission } from "../lib/contracts.ts";

function storedRequest(row: typeof requests.$inferSelect) {
  return storedRequestSchema.parse({ ...row, displayId: `WO-${String(row.id).padStart(6, "0")}` });
}

export function createRequest(db: AppDatabase, input: Submission) {
  const row = db.insert(requests).values(input).returning().get();
  if (!row) throw new Error("The database did not return the saved request.");
  return storedRequest(row);
}

export function listRequests(db: AppDatabase) {
  return db.select().from(requests).orderBy(desc(requests.createdAt), desc(requests.id)).all().map(storedRequest);
}

export function getRequest(db: AppDatabase, identifier: string) {
  if (!/^(?:WO-)?0*[1-9]\d*$/.test(identifier)) return null;
  const id = Number(identifier.replace(/^WO-/, ""));
  if (!Number.isSafeInteger(id)) return null;
  const row = db.select().from(requests).where(eq(requests.id, id)).get();
  return row ? storedRequest(row) : null;
}
