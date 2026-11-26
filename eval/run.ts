import { mkdirSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { cases } from "./cases.ts";
import { evaluationConfig } from "./config.ts";
import { gradeOutput, metricNames, outputSchema, reference, summarize, type Scores } from "./grading.ts";
import { buildDraftTool, systemPrompt } from "../src/lib/prompt.ts";
import { loadConfig } from "../src/lib/config.ts";

process.env.PROMPTFOO_DISABLE_TELEMETRY = "1";
process.env.PROMPTFOO_DISABLE_UPDATE = "1";

const argumentsList = process.argv.slice(2);
const caseArgument = argumentsList.find((argument) => argument.startsWith("--cases="));
if (argumentsList.some((argument) => argument !== "--smoke" && argument !== caseArgument) ||
    (argumentsList.includes("--smoke") && caseArgument)) {
  throw new Error("Usage: npm run eval -- [--smoke | --cases=id1,id2]");
}
const smoke = argumentsList.includes("--smoke");
const ids = caseArgument?.slice("--cases=".length).split(",");
if (ids && (new Set(ids).size !== ids.length || ids.some((id) => !cases.some((test) => test.id === id)))) {
  throw new Error("Every selected case ID must be known and appear exactly once.");
}
const selected = smoke ? cases.slice(0, 1) : ids ? cases.filter((test) => ids.includes(test.id)) : cases;
const { evaluate } = await import("promptfoo");
const record = await evaluate(evaluationConfig(selected), {
  cache: false, maxConcurrency: 1, showProgressBar: true,
});
const summary = await record.toEvaluateSummary();
const rows = summary.results.map((result) => {
  const test = selected[result.testIdx];
  if (!test) throw new Error("Promptfoo returned an unknown test index.");
  const parsed = outputSchema.safeParse(result.response?.output);
  return {
    id: test.id,
    description: test.description,
    expected: test.expected,
    draft: parsed.success ? parsed.data.draft : null,
    scores: parsed.success ? gradeOutput(parsed.data, test)
      : Object.fromEntries(metricNames.map((name) => [name, 0])) as Scores,
    elapsedMs: parsed.success ? parsed.data.elapsedMs : null,
    error: result.error ?? result.response?.error ?? null,
  };
});
if (rows.length !== selected.length) throw new Error("Promptfoo did not return every selected test case.");
const mode = smoke ? "smoke" : ids ? "focused" : "full";
const promptHash = createHash("sha256").update(JSON.stringify({
  systemPrompt, tool: buildDraftTool(reference), reference,
})).digest("hex");
const report = { mode, model: loadConfig().OPENAI_MODEL, promptHash, ...summarize(rows), rows };
mkdirSync("eval-results", { recursive: true });
writeFileSync(`eval-results/${new Date().toISOString().replaceAll(":", "-")}.json`, JSON.stringify(report, null, 2));
writeFileSync(`eval-results/${mode === "full" ? "latest" : mode}.json`, JSON.stringify(report, null, 2));
console.log(JSON.stringify({ ...report, rows: undefined }, null, 2));
if (!report.passed) process.exitCode = 1;
