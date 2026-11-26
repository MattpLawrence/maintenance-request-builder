import { openDatabase } from "../../../db/connection.ts";
import { loadReferenceData } from "../../../db/reference-data.ts";
import { AiUnavailableError, interpretWithAi } from "../../../lib/ai.ts";
import { loadConfig } from "../../../lib/config.ts";
import { invalidInput, readJson } from "../../../lib/http.ts";
import { interpretationRequestSchema, interpretationResponseSchema } from "../../../lib/contracts.ts";
import {
  applyButtonAnswer, decideClarification, groundDraft, groundLandmark, InvalidAnswerError,
} from "../../../lib/interpretation.ts";
import { toFieldErrors } from "../../../lib/validation.ts";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const body = await readJson(request);
  if (!body.success) return body.response;
  const parsed = interpretationRequestSchema.safeParse(body.data);
  if (!parsed.success) {
    return invalidInput(toFieldErrors(parsed.error));
  }
  const input = parsed.data;
  const config = loadConfig();
  const { db, sqlite } = openDatabase(config.DATABASE_PATH);
  try {
    const reference = loadReferenceData(db);
    const latest = input.answers.at(-1);
    let draft;
    if (latest && latest.kind !== "text") {
      if (!input.draft) throw new InvalidAnswerError("A draft is required for a button answer.");
      draft = applyButtonAnswer(input.draft, latest, reference);
    } else {
      draft = await interpretWithAi(input, reference, config);
    }
    draft = groundDraft(draft, reference);
    draft.landmark = groundLandmark(draft.landmark, [
      input.description, ...input.answers.filter((answer) => answer.kind === "text").map((answer) => answer.value),
    ]);
    return Response.json(interpretationResponseSchema.parse(decideClarification(draft, reference)));
  } catch (error) {
    if (error instanceof AiUnavailableError) {
      return Response.json(interpretationResponseSchema.parse({
        status: "error", code: "AI_UNAVAILABLE", message: error.message,
      }), { status: 503 });
    }
    if (error instanceof InvalidAnswerError) {
      return invalidInput({ answers: [error.message] });
    }
    console.error("Interpretation request failed", { reason: error instanceof Error ? error.name : "Unknown error" });
    throw error;
  } finally {
    sqlite.close();
  }
}
