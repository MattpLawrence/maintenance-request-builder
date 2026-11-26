import { afterEach, expect, it, vi } from "vitest";
import { AiUnavailableError, interpretWithAi } from "../src/lib/ai.ts";
import { cases } from "./cases.ts";
import { evaluationConfig } from "./config.ts";
import { reference } from "./grading.ts";

vi.mock("../src/lib/ai.ts", async (importOriginal) => ({
  ...await importOriginal<typeof import("../src/lib/ai.ts")>(),
  interpretWithAi: vi.fn(),
}));
vi.mock("../src/lib/config.ts", () => ({
  loadConfig: () => ({ OPENAI_API_KEY: "synthetic-key", OPENAI_MODEL: "synthetic-model" }),
}));

afterEach(() => {
  vi.clearAllMocks();
  vi.unstubAllEnvs();
});

it("runs Promptfoo assertions through the shared interpreter without live calls", async () => {
  vi.stubEnv("PROMPTFOO_DISABLE_TELEMETRY", "1");
  vi.stubEnv("PROMPTFOO_DISABLE_UPDATE", "1");
  const { evaluate } = await import("promptfoo");
  vi.mocked(interpretWithAi).mockResolvedValueOnce({
    requestType: "report", scope: "facilities", issueObservable: true,
    buildingId: "bldg-b", areaCandidateIds: ["area-b-restroom"], landmark: null,
    categoryId: "plumbing", assetId: null,
  });
  const record = await evaluate(evaluationConfig(cases.slice(0, 1)), {
    cache: false, maxConcurrency: 1, showProgressBar: false, silent: true,
  });
  const summary = await record.toEvaluateSummary();
  expect(summary.results).toHaveLength(1);
  expect(summary.results[0].success).toBe(true);
  expect(summary.results[0].namedScores.rawIds).toBe(1);
  expect(interpretWithAi).toHaveBeenCalledWith(
    { description: cases[0].description, answers: [] }, reference,
    { OPENAI_API_KEY: "synthetic-key", OPENAI_MODEL: "synthetic-model" },
  );
}, 15_000);

it("returns an explicit provider error rather than a success-shaped fallback", async () => {
  vi.mocked(interpretWithAi).mockRejectedValueOnce(new AiUnavailableError("AI assistance is unavailable."));
  const provider = evaluationConfig().providers;
  expect(Array.isArray(provider)).toBe(true);
  if (!Array.isArray(provider) || typeof provider[0] !== "object" || !("callApi" in provider[0]) ||
      typeof provider[0].callApi !== "function") {
    throw new Error("Expected the configured application provider.");
  }
  const result = await provider[0].callApi(cases[0].description);
  expect(result).toEqual({ error: "AI assistance is unavailable.", cached: false });
});
