import type { FieldErrors } from "./contracts.ts";

export function invalidInput(fieldErrors: FieldErrors) {
  return Response.json({ error: { code: "INVALID_INPUT", fieldErrors } }, { status: 400 });
}

export async function readJson(request: Request) {
  try {
    const data: unknown = await request.json();
    return { success: true as const, data };
  } catch (error) {
    if (!(error instanceof SyntaxError)) throw error;
    return {
      success: false as const,
      response: invalidInput({ _form: ["Send a valid JSON request."] }),
    };
  }
}
