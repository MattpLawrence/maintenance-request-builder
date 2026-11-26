import { expect, it } from "vitest";
import { buildings, areas, assets, categories } from "../db/seed-data.ts";
import { aiDraftSchema, type AiDraft } from "./contracts.ts";
import { applyButtonAnswer, decideClarification, groundDraft, groundLandmark, matchTextAnswer } from "./interpretation.ts";

const reference = { buildings, areas, assets, categories };
const draft: AiDraft = {
  requestType: "report", scope: "facilities", issueObservable: true,
  buildingId: "bldg-b", areaCandidateIds: ["area-b-restroom"], landmark: null,
  categoryId: "plumbing", assetId: "asset-b-restroom-faucet",
};

it("selects an offered area deterministically and advances a complete report to ready", () => {
  const updated = applyButtonAnswer({
    ...draft, areaCandidateIds: [], assetId: null,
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
  const ambiguous = { ...draft, areaCandidateIds: [] };
  expect(() => applyButtonAnswer(ambiguous, { kind: "area", value: "invented-area" }, reference))
    .toThrow("offered recognized options");
  expect(() => applyButtonAnswer(ambiguous, { kind: "area", value: "area-c-main" }, reference))
    .toThrow("offered recognized options");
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
  [{ buildingId: null, areaCandidateIds: [] }, "clarification", "building"],
  [{ buildingId: null, areaCandidateIds: ["area-a-break-room", "area-b-break-room"] }, "clarification", "building"],
  [{ assetId: null, categoryId: "other-needs-triage" }, "ready", null],
] satisfies [Partial<AiDraft>, string, string | null][])(
  "applies earlier clarification rules before all applicable later rules",
  (changes, status, questionKind) => {
    const result = decideClarification({ ...draft, ...changes }, reference);
    expect(result.status).toBe(status);
    if (result.status === "clarification") expect(result.question.kind).toBe(questionKind);
  },
);

it("asks only for a building first, then rooms in that building including the general area", () => {
  const unknown = { ...draft, buildingId: null, areaCandidateIds: [], assetId: null };
  const all = decideClarification(unknown, reference);
  if (all.status !== "clarification" || all.question.kind !== "building") throw new Error("Expected building question");
  expect(all.question.options.map((option) => option.id)).toEqual(["bldg-a", "bldg-b", "bldg-c", "bldg-d"]);
  const selected = applyButtonAnswer(unknown, { kind: "building", value: "bldg-b" }, reference);
  const room = decideClarification(selected, reference);
  if (room.status !== "clarification" || room.question.kind !== "area") throw new Error("Expected room question");
  expect(room.question.options).toHaveLength(5);
  expect(room.question.options.every((option) => option.building === "Building B")).toBe(true);
  expect(room.question.options.find((option) => option.id === "area-b-main")).toEqual({
    id: "area-b-main", label: "Other / general area", building: "Building B",
  });
  expect(room.question.options.find((option) => option.id === "area-b-restroom")?.label).toBe("Restroom");
  const general = applyButtonAnswer(selected, { kind: "area", value: "area-b-main" }, reference);
  expect(decideClarification(general, reference)).toMatchObject({ status: "ready", draft: { landmark: null } });
});

it("restricts building choices to candidates and skips a room resolved by the building answer", () => {
  const ambiguous = { ...draft, buildingId: null, areaCandidateIds: ["area-a-break-room", "area-b-break-room"] };
  const result = decideClarification(ambiguous, reference);
  if (result.status !== "clarification" || result.question.kind !== "building") throw new Error("Expected building question");
  expect(result.question.options.map((option) => option.id)).toEqual(["bldg-a", "bldg-b"]);
  expect(() => applyButtonAnswer(ambiguous, { kind: "building", value: "bldg-c" }, reference)).toThrow("offered");
  const selected = applyButtonAnswer(ambiguous, { kind: "building", value: "bldg-b" }, reference);
  expect(decideClarification(selected, reference)).toMatchObject({
    status: "ready", draft: { buildingId: "bldg-b", areaCandidateIds: ["area-b-break-room"] },
  });
});

it("skips the building question for same-building ambiguity and offers relevant rooms plus general area", () => {
  const result = decideClarification({
    ...draft, buildingId: null, areaCandidateIds: ["area-b-restroom", "area-b-break-room"],
  }, reference);
  if (result.status !== "clarification" || result.question.kind !== "area") throw new Error("Expected room question");
  expect(result.question.options.map((option) => option.id)).toEqual(["area-b-main", "area-b-restroom", "area-b-break-room"]);
});

it("recognizes typed names and aliases within the current question without guessing unknown or ambiguous replies", () => {
  const unknown = { ...draft, buildingId: null, areaCandidateIds: [] };
  expect(matchTextAnswer(unknown, "  BLDG   C ", reference)).toEqual({ kind: "building", value: "bldg-c" });
  const room = { ...draft, areaCandidateIds: [] };
  expect(matchTextAnswer(room, "WASHROOM", reference)).toEqual({ kind: "area", value: "area-b-restroom" });
  expect(matchTextAnswer(room, "Other", reference)).toEqual({ kind: "area", value: "area-b-main" });
  expect(matchTextAnswer(room, "Building B", reference)).toBeNull();
  expect(matchTextAnswer(room, "room ZX-999", reference)).toBeNull();
  expect(matchTextAnswer(draft, "restroom", reference)).toBeNull();
  const duplicateAlias = { ...reference, areas: reference.areas.map((area) =>
    area.id === "area-b-break-room" ? { ...area, aliases: [...area.aliases, "washroom"] } : area) };
  expect(matchTextAnswer(room, "washroom", duplicateAlias)).toBeNull();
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
    ...draft, buildingId: null, areaCandidateIds: ["area-a-restroom", "area-b-restroom"],
  }, reference).assetId).toBeNull();
  expect(groundDraft({ ...draft, areaCandidateIds: [] }, reference).assetId).toBeNull();
});

it("validates the building field and grounds unknown or mismatched buildings and rooms", () => {
  expect(aiDraftSchema.safeParse({ ...draft, buildingId: "" }).success).toBe(false);
  expect(aiDraftSchema.safeParse({ ...draft, buildingId: 1 }).success).toBe(false);
  expect(groundDraft({ ...draft, buildingId: "invented", areaCandidateIds: [] }, reference).buildingId).toBeNull();
  expect(groundDraft({ ...draft, buildingId: "bldg-c" }, reference)).toMatchObject({
    buildingId: "bldg-c", areaCandidateIds: [], assetId: null,
  });
  expect(groundDraft({ ...draft, buildingId: null }, reference).buildingId).toBe("bldg-b");
});
