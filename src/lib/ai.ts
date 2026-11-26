import OpenAI from "openai";
import type { ReferenceData } from "../db/reference-data.ts";
import { loadConfig, type Config } from "./config.ts";
import { aiDraftSchema, type InterpretationRequest } from "./contracts.ts";
import { buildDraftTool, buildPrompt } from "./prompt.ts";

export class AiUnavailableError extends Error {
  readonly code = "AI_UNAVAILABLE";
}

function invalidOutput(reason: string): never {
  console.error("AI interpretation failed", { reason });
  throw new AiUnavailableError("AI assistance is unavailable. Retry or continue manually.");
}

export async function interpretWithAi(
  input: Pick<InterpretationRequest, "description" | "answers">,
  reference: ReferenceData,
  config: Pick<Config, "OPENAI_API_KEY" | "OPENAI_MODEL"> = loadConfig(),
) {
  const prompt = buildPrompt(input, reference);
  const draftTool = buildDraftTool(reference);
  const client = new OpenAI({
    apiKey: config.OPENAI_API_KEY, timeout: 15_000, maxRetries: 0,
  });
  try {
    const response = await client.chat.completions.create({
      model: config.OPENAI_MODEL,
      max_completion_tokens: 1_024,
      temperature: 0,
      store: false,
      messages: [
        { role: "system", content: prompt.system },
        { role: "user", content: prompt.user },
      ],
      tools: [draftTool],
      tool_choice: { type: "function", function: { name: draftTool.function.name } },
      parallel_tool_calls: false,
    });
    const message = response.choices[0]?.message;
    const call = message?.tool_calls?.[0];
    if (response.choices.length !== 1 || message?.content || message?.refusal ||
        message?.tool_calls?.length !== 1 || call?.type !== "function" ||
        call.function.name !== draftTool.function.name) {
      invalidOutput("Expected exactly one draft_request tool result");
    }
    let toolInput: unknown;
    try {
      toolInput = JSON.parse(call.function.arguments);
    } catch (error) {
      if (!(error instanceof SyntaxError)) throw error;
      invalidOutput("Tool arguments were not valid JSON");
    }
    const parsed = aiDraftSchema.safeParse(toolInput);
    if (!parsed.success) invalidOutput("Tool input failed draft-schema validation");
    return parsed.data;
  } catch (error) {
    if (!(error instanceof OpenAI.APIError)) throw error;
    console.error("AI interpretation failed", { reason: error.name, status: error.status });
    throw new AiUnavailableError("AI assistance is unavailable. Retry or continue manually.", { cause: error });
  }
}
