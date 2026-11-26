import OpenAI from "openai";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { buildings, areas, assets, categories } from "../db/seed-data.ts";
import { AiUnavailableError, interpretWithAi } from "./ai.ts";
import { buildDraftTool } from "./prompt.ts";

const { create, constructorOptions } = vi.hoisted(() => ({
  create: vi.fn(), constructorOptions: vi.fn(),
}));

vi.mock("openai", async (importOriginal) => {
  const original = await importOriginal<typeof import("openai")>();
  return {
    ...original,
    default: class extends original.default {
      constructor(options: ConstructorParameters<typeof original.default>[0]) {
        super(options);
        constructorOptions(options);
        this.chat.completions.create = create;
      }
    },
  };
});

const reference = { buildings, areas, assets, categories };
const input = { description: "The restroom faucet in Building B is leaking.", answers: [] };
const config = { OPENAI_API_KEY: "synthetic-test-key", OPENAI_MODEL: "gpt-4.1-mini" };
const draft = {
  requestType: "report", scope: "facilities", issueObservable: true,
  buildingId: "bldg-b", areaCandidateIds: ["area-b-restroom"], landmark: null,
  categoryId: "plumbing", assetId: "asset-b-restroom-faucet",
};

function toolResponse(argumentsText: string) {
  return {
    choices: [{
      message: {
        content: null,
        tool_calls: [{ type: "function", function: { name: "draft_request", arguments: argumentsText } }],
      },
    }],
  };
}

beforeEach(() => {
  create.mockReset();
  constructorOptions.mockClear();
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

it("uses a single forced schema tool, configured model, temperature zero, and a bounded call", async () => {
  create.mockResolvedValue(toolResponse(JSON.stringify(draft)));
  await expect(interpretWithAi(input, reference, config)).resolves.toEqual(draft);
  expect(constructorOptions).toHaveBeenCalledWith({
    apiKey: "synthetic-test-key", timeout: 15_000, maxRetries: 0,
  });
  expect(create).toHaveBeenCalledTimes(1);
  expect(create).toHaveBeenCalledWith(expect.objectContaining({
    model: "gpt-4.1-mini", temperature: 0, parallel_tool_calls: false, store: false,
    tools: [buildDraftTool(reference)], tool_choice: { type: "function", function: { name: "draft_request" } },
  }));
});

it.each([
  new OpenAI.APIConnectionTimeoutError(),
  new OpenAI.APIError(500, { error: "synthetic" }, "API error", new Headers()),
])("maps SDK failures to AI_UNAVAILABLE and logs safe metadata", async (error) => {
  create.mockRejectedValue(error);
  await expect(interpretWithAi(input, reference, config)).rejects.toMatchObject({ code: "AI_UNAVAILABLE" });
  expect(console.error).toHaveBeenCalled();
});

it.each([
  toolResponse(JSON.stringify({ ...draft, urgency: "high" })),
  toolResponse(JSON.stringify({ ...draft, issueObservable: "yes" })),
  toolResponse("{"),
  { choices: [{ message: { content: "Unwanted model prose" } }] },
  { choices: [] },
])("rejects malformed, schema-invalid, and non-tool output without a partial draft", async (response) => {
  create.mockResolvedValue(response);
  await expect(interpretWithAi(input, reference, config)).rejects.toBeInstanceOf(AiUnavailableError);
});

it("does not hide unexpected programming errors as an AI outage", async () => {
  const error = new TypeError("Synthetic programming error");
  create.mockRejectedValue(error);
  await expect(interpretWithAi(input, reference, config)).rejects.toBe(error);
});
