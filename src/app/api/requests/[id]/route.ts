import { openDatabase } from "../../../../db/connection.ts";
import { getRequest } from "../../../../db/requests.ts";

export const runtime = "nodejs";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const { db, sqlite } = openDatabase();
  try {
    const request = getRequest(db, id);
    if (!request) {
      return Response.json({ error: { code: "NOT_FOUND", message: "Request not found." } }, { status: 404 });
    }
    return Response.json({ request });
  } finally {
    sqlite.close();
  }
}
