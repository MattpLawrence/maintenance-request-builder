import { z } from "zod";
import { apiErrorSchema, interpretationResponseSchema, type FieldErrors } from "./contracts.ts";

export class ApiFailure extends Error {
  readonly code: string;
  readonly fieldErrors: FieldErrors;

  constructor(message: string, code: string, fieldErrors: FieldErrors = {}) {
    super(message);
    this.code = code;
    this.fieldErrors = fieldErrors;
  }
}

export async function requestJson<T>(url: string, schema: z.ZodType<T>, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url, init);
  } catch (error) {
    if (!(error instanceof TypeError)) throw error;
    throw new ApiFailure("Could not connect. Your entered details are still here; try again.", "NETWORK_ERROR");
  }
  let body: unknown;
  try {
    body = await response.json();
  } catch (error) {
    if (!(error instanceof SyntaxError)) throw error;
    throw new ApiFailure("The server returned an unreadable response. Try again.", "INVALID_RESPONSE");
  }
  if (!response.ok) {
    const error = apiErrorSchema.safeParse(body);
    if (error.success) {
      throw new ApiFailure(
        error.data.error.message ?? "Check the highlighted fields.",
        error.data.error.code, error.data.error.fieldErrors,
      );
    }
    const interpretation = interpretationResponseSchema.safeParse(body);
    if (interpretation.success && interpretation.data.status === "error") {
      throw new ApiFailure(interpretation.data.message, interpretation.data.code);
    }
    throw new ApiFailure(`The request failed (HTTP ${response.status}). Try again.`, "SERVER_ERROR");
  }
  const parsed = schema.safeParse(body);
  if (!parsed.success) throw new ApiFailure("The server returned invalid data. Try again.", "INVALID_RESPONSE");
  return parsed.data;
}

export function jsonBody(body: unknown): RequestInit {
  return { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) };
}
