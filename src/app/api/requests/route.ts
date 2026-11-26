import Database from "better-sqlite3";
import { openDatabase } from "../../../db/connection.ts";
import { loadReferenceData } from "../../../db/reference-data.ts";
import { createRequest, listRequests } from "../../../db/requests.ts";
import { loadConfig } from "../../../lib/config.ts";
import { invalidInput, readJson } from "../../../lib/http.ts";
import { toFieldErrors, validateSubmission } from "../../../lib/validation.ts";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const body = await readJson(request);
  if (!body.success) return body.response;
  const config = loadConfig();
  const { db, sqlite } = openDatabase(config.DATABASE_PATH);
  try {
    const result = validateSubmission(body.data, loadReferenceData(db), config.ALLOWED_EMAIL_DOMAINS);
    if (!result.success) return invalidInput(toFieldErrors(result.error));
    return Response.json({ request: createRequest(db, result.data) }, { status: 201 });
  } catch (error) {
    if (!(error instanceof Database.SqliteError)) throw error;
    console.error("Saving request failed", { code: error.code });
    return Response.json({
      error: { code: "SAVE_FAILED", message: "Your request was not saved. Keep your details and try again." },
    }, { status: 500 });
  } finally {
    sqlite.close();
  }
}

export async function GET() {
  const { db, sqlite } = openDatabase();
  try {
    return Response.json({ requests: listRequests(db) });
  } finally {
    sqlite.close();
  }
}
