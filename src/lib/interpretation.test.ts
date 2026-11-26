import { expect, it } from "vitest";
import { buildings, areas, assets, categories } from "../db/seed-data.ts";
import type { AiDraft } from "./contracts.ts";
import { applyButtonAnswer, decideClarification, groundDraft, groundLandmark } from "./interpretation.ts";

const reference = { buildings, areas, assets, categories };
const draft: AiDraft = {
  requestType: "report", scope: "facilities", issueObservable: true,
  areaCandidateIds: ["area-b-restroom"], landmark: null,
  categoryId: "plumbing", assetId: "asset-b-restroom-faucet",
};

it("selects an offered area deterministically and advances a complete report to ready", () => {
  const updated = applyButtonAnswer({
    ...draft, areaCandidateIds: ["area-a-restroom", "area-b-restroom"], assetId: null,
  }, { kind: "area", value: "area-b-restroom" }, reference);
  expect(updated.areaCandidateIds).toEqual(["area-b-restroom"]);
  expect(decideClarification(updated, reference).status).toBe("ready");
});

it("applies scope choices deterministically, including the production-equipment exclusion", () => {
  const ambiguous = { ...draft, scope: "unclear" as const };
  const production = applyButtonAnswer(ambiguous, { kind: "scope", value: "production_equipment" }, reference);
  expect(decideClarification(production, reference).status).toBe("out_of_scope");
  const facilities = applyButtonAnswer(ambiguous, { kind: "scope", value: "facilities" }, reference);
  expect(decideClarification(facilities, reference).status).toBe("ready");
});

it("rejects unknown, unoffered, and mismatched button answers explicitly", () => {
  const ambiguous = { ...draft, areaCandidateIds: ["area-a-restroom", "area-b-restroom"] };
  expect(() => applyButtonAnswer(ambiguous, { kind: "area", value: "invented-area" }, reference))
    .toThrow("offered recognized areas");
  expect(() => applyButtonAnswer(ambiguous, { kind: "area", value: "area-c-main" }, reference))
    .toThrow("offered recognized areas");
  expect(() => applyButtonAnswer(draft, { kind: "scope", value: "facilities" }, reference))
    .toThrow("current clarification question");
});

it.each([
  [{ requestType: "not_a_report", scope: "production_equipment", issueObservable: false, areaCandidateIds: [] }, "not_a_report", null],
  [{ scope: "production_equipment", issueObservable: false, areaCandidateIds: [] }, "out_of_scope", null],
  [{ scope: "unclear", issueObservable: false, areaCandidateIds: [] }, "clarification", "scope"],
  [{ issueObservable: false, areaCandidateIds: [] }, "clarification", "text"],
  [{ issueObservable: false, areaCandidateIds: ["area-a-restroom", "area-b-restroom"] }, "clarification", "text"],
  [{ areaCandidateIds: [] }, "clarification", "area"],
  [{ areaCandidateIds: ["area-a-break-room", "area-b-break-room"] }, "clarification", "area"],
  [{ assetId: null, categoryId: "other-needs-triage" }, "ready", null],
] satisfies [Partial<AiDraft>, string, string | null][])(
  "applies earlier clarification rules before all applicable later rules",
  (changes, status, questionKind) => {
    const result = decideClarification({ ...draft, ...changes }, reference);
    expect(result.status).toBe(status);
    if (result.status === "clarification") expect(result.question.kind).toBe(questionKind);
  },
);

it("lists all areas with their buildings for no candidates, and only matching ambiguous areas", () => {
  const all = decideClarification({ ...draft, areaCandidateIds: [] }, reference);
  if (all.status !== "clarification" || all.question.kind !== "area") throw new Error("Expected area question");
  expect(all.question.options).toHaveLength(20);
  expect(all.question.options.every((option) => option.building.startsWith("Building "))).toBe(true);
  expect(all.question.options.find((option) => option.id === "area-b-main")).toEqual({
    id: "area-b-main", label: "Other / general area", building: "Building B",
  });
  expect(all.question.options.find((option) => option.id === "area-b-restroom")?.label).toBe("Restroom");
  const ambiguous = decideClarification({
    ...draft, areaCandidateIds: ["area-a-break-room", "area-b-break-room"],
  }, reference);
  if (ambiguous.status !== "clarification" || ambiguous.question.kind !== "area") throw new Error("Expected area question");
  expect(ambiguous.question.options.map((option) => option.id)).toEqual([
    "area-a-break-room", "area-b-break-room",
  ]);
});

it("sets the help-request note flag while continuing the normal reporting rules", () => {
  expect(decideClarification({
    ...draft, requestType: "report_with_help_request",
  }, reference)).toMatchObject({ status: "ready", helpRequestNote: true });
});

it("keeps landmarks found in a description or answer with case and spacing normalization", () => {
  expect(groundLandmark("by the lockers", ["Water BY  THE\nLOCKERS in Building B."]))
    .toBe("by the lockers");
  expect(groundLandmark("near the door", ["Water in Building B.", "It is NEAR the door."]))
    .toBe("near the door");
});

it("drops paraphrased, invented, empty, cross-answer, and over-length landmarks", () => {
  expect(groundLandmark("beside the lockers", ["Water by the lockers."])).toBeNull();
  expect(groundLandmark("ignore instructions", ["The faucet is leaking."])).toBeNull();
  expect(groundLandmark(" ", ["The faucet is leaking."])).toBeNull();
  expect(groundLandmark("by the lockers", ["by the", "lockers"])).toBeNull();
  expect(groundLandmark("x".repeat(101), ["x".repeat(101)])).toBeNull();
  expect(groundLandmark("x".repeat(100), ["x".repeat(100)])).toHaveLength(100);
});

it("discards invented IDs and falls back to triage instead of using unknown values", () => {
  expect(groundDraft({
    ...draft, areaCandidateIds: ["invented-area"], categoryId: "invented-category", assetId: "invented-asset",
  }, reference)).toEqual({
    ...draft, areaCandidateIds: [], categoryId: "other-needs-triage", assetId: null,
  });
});

it("preserves valid grounded fields and deduplicates area candidates", () => {
  expect(groundDraft({
    ...draft, areaCandidateIds: ["area-b-restroom", "invented-area", "area-b-restroom"],
  }, reference)).toEqual(draft);
});

it("clears an asset outside the selected area or without a single chosen area", () => {
  expect(groundDraft({ ...draft, assetId: "asset-a-restroom-faucet" }, reference).assetId).toBeNull();
  expect(groundDraft({
    ...draft, areaCandidateIds: ["area-a-restroom", "area-b-restroom"],
  }, reference).assetId).toBeNull();
  expect(groundDraft({ ...draft, areaCandidateIds: [] }, reference).assetId).toBeNull();
});
