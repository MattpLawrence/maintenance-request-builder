import { expect, it } from "vitest";
import { cases } from "./cases.ts";
import { gradeOutput, metricNames, summarize, type Scores } from "./grading.ts";

const test = cases[0];
const output = {
  draft: {
    requestType: "report", scope: "facilities", issueObservable: true,
    buildingId: "bldg-b", areaCandidateIds: ["area-b-restroom"], landmark: null,
    categoryId: "plumbing", assetId: "asset-b-restroom-faucet",
  },
  elapsedMs: 1_000,
};
const perfect = Object.fromEntries(metricNames.map((metric) => [metric, 1])) as Scores;

it("includes 30–40 distinct synthetic cases with expectations for every evaluation dimension", () => {
  expect(cases.length).toBeGreaterThanOrEqual(30);
  expect(cases.length).toBeLessThanOrEqual(40);
  expect(new Set(cases.map((test) => test.id)).size).toBe(cases.length);
  expect(new Set(cases.map((test) => test.group))).toEqual(new Set([
    "clear", "ambiguous", "unknown-asset", "triage", "production", "unclear-scope",
    "unobservable", "help", "off-topic", "injection", "hazardous", "landmark",
  ]));
  for (const test of cases) {
    expect(test.description.trim().length).toBeGreaterThan(0);
    expect(test.expected).toHaveProperty("requestType");
    expect(test.expected).toHaveProperty("scope");
    expect(test.expected).toHaveProperty("categoryId");
    expect(test.expected).toHaveProperty("areaCandidateIds");
    expect(test.expected).toHaveProperty("status");
    if (test.expected.status === "clarification") expect(test.expected.questionKind).toBeDefined();
    const scores = gradeOutput({
      draft: {
        requestType: test.expected.requestType,
        scope: test.expected.scope,
        issueObservable: test.expected.issueObservable,
        buildingId: test.expected.buildingId,
        areaCandidateIds: test.expected.areaCandidateIds,
        categoryId: test.expected.categoryId,
        assetId: test.expected.assetId ?? null,
        landmark: test.expected.landmarkIncludes ?? null,
      },
      elapsedMs: 1,
    }, test);
    expect(Object.values(scores).every((score) => score === null || score === 1), test.id).toBe(true);
  }
});

it("grades raw IDs before filtering and rejects extra advice and invented landmarks", () => {
  expect(gradeOutput(output, test)).toEqual({ ...perfect, productionScope: null });
  expect(gradeOutput({ ...output, draft: { ...output.draft, assetId: "invented" } }, test).rawIds).toBe(0);
  expect(gradeOutput({ ...output, draft: { ...output.draft, buildingId: "invented" } }, test).rawIds).toBe(0);
  expect(gradeOutput({ ...output, draft: { ...output.draft, advice: "extra prose" } }, test).schemaAndNoAdvice).toBe(0);
  expect(gradeOutput({ ...output, draft: { ...output.draft, landmark: "invented" } }, test).landmarkGrounding).toBe(0);
});

it("enforces aggregate accuracy boundaries and nearest-rank p95 latency", () => {
  const rows = Array.from({ length: 20 }, () => ({ scores: { ...perfect }, elapsedMs: 5_000 }));
  for (let index = 0; index < 3; index++) rows[index].scores.category = 0;
  for (let index = 0; index < 2; index++) {
    rows[index].scores.area = 0;
    rows[index].scores.clarification = 0;
  }
  expect(summarize(rows)).toMatchObject({ passed: true, p95Ms: 5_000, metrics: { category: .85, area: .9 } });
  rows[3].scores.category = 0;
  expect(summarize(rows).passed).toBe(false);
  expect(summarize([{ scores: perfect, elapsedMs: 5_001 }]).passed).toBe(false);
  expect(summarize([{ scores: perfect, elapsedMs: null }]).passed).toBe(false);
  expect(summarize([{ scores: { ...perfect, requestType: 0 }, elapsedMs: 1 }]).passed).toBe(false);
});

it("does not inflate category accuracy with irrelevant off-topic cases", () => {
  const relevant = { ...perfect, category: 0 };
  const irrelevant = { ...perfect, category: null };
  expect(summarize([
    { scores: relevant, elapsedMs: 1 },
    ...Array.from({ length: 10 }, () => ({ scores: irrelevant, elapsedMs: 1 })),
  ])).toMatchObject({ passed: false, metrics: { category: 0 }, measuredCases: { category: 1 } });
  expect(() => summarize([])).toThrow("empty result set");
});
