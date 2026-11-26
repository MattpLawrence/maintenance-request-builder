import type { ApiProvider, EvaluateTestSuite } from "promptfoo";
import { AiUnavailableError, interpretWithAi } from "../src/lib/ai.ts";
import { loadConfig } from "../src/lib/config.ts";
import { cases, type EvaluationCase } from "./cases.ts";
import { gradeOutput, metricNames, reference } from "./grading.ts";

export function evaluationConfig(selected: EvaluationCase[] = cases): EvaluateTestSuite {
  const config = loadConfig();
  const provider: ApiProvider = {
    id: () => `workorder-express:${config.OPENAI_MODEL}`,
    handlesOwnRetries: true,
    async callApi(description) {
      const start = performance.now();
      try {
        const draft = await interpretWithAi({ description, answers: [] }, reference, config);
        return { output: { draft, elapsedMs: performance.now() - start }, cached: false };
      } catch (error) {
        if (!(error instanceof AiUnavailableError)) throw error;
        return { error: error.message, cached: false };
      }
    },
  };
  return {
    description: "WorkOrder Express grounded request interpretation",
    prompts: ["{{description}}"],
    providers: [provider],
    sharing: false,
    writeLatestResults: false,
    tests: selected.map((test) => ({
      description: test.id,
      vars: { description: test.description },
      assert: metricNames.map((metric) => ({
        type: "javascript" as const,
        metric,
        value: (output: string) => {
          let data: unknown;
          try { data = JSON.parse(output); }
          catch (error) { if (!(error instanceof SyntaxError)) throw error; return false; }
          const score = gradeOutput(data, test)[metric];
          return score === null || score === 1;
        },
      })),
    })),
  };
}
