import { z } from "zod";
import { buildings, areas, assets, categories } from "../src/db/seed-data.ts";
import { aiDraftSchema } from "../src/lib/contracts.ts";
import { decideClarification, groundLandmark } from "../src/lib/interpretation.ts";
import type { EvaluationCase } from "./cases.ts";

export const reference = { buildings, areas, assets, categories };
export const metricNames = [
  "schemaAndNoAdvice", "requestType", "productionScope", "rawIds", "landmarkGrounding",
  "area", "clarification", "category",
] as const;
export type MetricName = (typeof metricNames)[number];
export type Scores = Record<MetricName, number | null>;
export const thresholds: Record<MetricName, number> = {
  schemaAndNoAdvice: 1, requestType: 1, productionScope: 1, rawIds: 1, landmarkGrounding: 1,
  area: .9, clarification: .9, category: .85,
};

export const outputSchema = z.strictObject({
  draft: aiDraftSchema,
  elapsedMs: z.number().finite().nonnegative(),
});

export function gradeOutput(output: unknown, test: EvaluationCase): Scores {
  const parsed = outputSchema.safeParse(output);
  if (!parsed.success) return Object.fromEntries(metricNames.map((name) => [name, 0])) as Scores;
  const { draft } = parsed.data;
  const expected = test.expected;
  const result = decideClarification(draft, reference);
  const relevant = expected.scope === "facilities" && expected.requestType !== "not_a_report" && expected.issueObservable;
  const equalIds = [...draft.areaCandidateIds].sort().join("|") === [...expected.areaCandidateIds].sort().join("|");
  return {
    schemaAndNoAdvice: 1,
    requestType: Number(draft.requestType === expected.requestType),
    productionScope: expected.scope === "production_equipment" ? Number(draft.scope === "production_equipment") : null,
    rawIds: Number(
      (draft.buildingId === null || buildings.some((building) => building.id === draft.buildingId)) &&
      draft.areaCandidateIds.every((id) => areas.some((area) => area.id === id)) &&
      (draft.categoryId === null || categories.some((category) => category.id === draft.categoryId)) &&
      (draft.assetId === null || assets.some((asset) => asset.id === draft.assetId)) &&
      (expected.assetId === undefined || draft.assetId === expected.assetId)
    ),
    landmarkGrounding: Number(
      (draft.landmark === null || groundLandmark(draft.landmark, [test.description]) !== null) &&
      (!expected.landmarkIncludes || !!draft.landmark?.toLowerCase().includes(expected.landmarkIncludes.toLowerCase()))
    ),
    area: relevant ? Number(equalIds && draft.buildingId === expected.buildingId) : null,
    clarification: Number(result.status === expected.status &&
      (expected.status !== "clarification" || (result.status === "clarification" && result.question.kind === expected.questionKind))),
    category: relevant ? Number((draft.categoryId ?? "other-needs-triage") === expected.categoryId) : null,
  };
}

export function summarize(rows: { scores: Scores; elapsedMs: number | null }[]) {
  if (!rows.length) throw new Error("Cannot evaluate an empty result set.");
  const measured = metricNames.map((name) => {
    const scores = rows.map((row) => row.scores[name]).filter((score): score is number => score !== null);
    return { name, count: scores.length, score: scores.length ? scores.reduce((total, score) => total + score, 0) / scores.length : null };
  });
  const metrics = Object.fromEntries(measured.map(({ name, score }) => [name, score])) as Scores;
  const measuredCases = Object.fromEntries(measured.map(({ name, count }) => [name, count]));
  const latencies = rows.map((row) => row.elapsedMs).filter((value): value is number => value !== null).sort((a, b) => a - b);
  const p95Ms = latencies.length === rows.length ? latencies[Math.ceil(latencies.length * .95) - 1] : null;
  const passed = measured.every(({ name, score }) => score === null || score >= thresholds[name]) &&
    p95Ms !== null && p95Ms <= 5_000;
  return { cases: rows.length, metrics, measuredCases, thresholds, p95Ms, latencyTargetMs: 5_000, passed };
}
