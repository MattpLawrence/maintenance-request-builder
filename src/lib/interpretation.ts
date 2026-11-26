import type { ReferenceData } from "../db/reference-data.ts";
import type { AiDraft, Answer, InterpretationResponse } from "./contracts.ts";
import { areaDisplayName } from "./area-label.ts";

export class InvalidAnswerError extends Error {}

export function applyButtonAnswer(
  draft: AiDraft, answer: Exclude<Answer, { kind: "text" }>, reference: ReferenceData,
): AiDraft {
  const current = decideClarification(draft, reference);
  if (current.status !== "clarification" || current.question.kind !== answer.kind) {
    throw new InvalidAnswerError("This answer does not match the current clarification question.");
  }
  if (answer.kind === "scope") return groundDraft({ ...draft, scope: answer.value }, reference);
  if (current.question.kind !== "area" || !current.question.options.some((option) => option.id === answer.value)) {
    throw new InvalidAnswerError("Choose one of the offered recognized areas.");
  }
  return groundDraft({ ...draft, areaCandidateIds: [answer.value] }, reference);
}

export const helpRequestMessage = "WorkOrder Express can't give repair instructions. We'll send this to facilities.";
export const notReportMessage = "WorkOrder Express only creates facilities maintenance requests. For example: The restroom faucet in Building B is leaking.";
export const outOfScopeMessage = "Production-equipment issues are outside WorkOrder Express's scope. Use your site's established production-equipment reporting process.";

export function decideClarification(
  draft: AiDraft, reference: ReferenceData,
): Exclude<InterpretationResponse, { status: "error" }> {
  const grounded = groundDraft(draft, reference);
  const fields = { draft: grounded, helpRequestNote: grounded.requestType === "report_with_help_request" };
  if (grounded.requestType === "not_a_report") {
    return { status: "not_a_report", ...fields, message: notReportMessage };
  }
  if (grounded.scope === "production_equipment") {
    return { status: "out_of_scope", ...fields, message: outOfScopeMessage };
  }
  if (grounded.scope === "unclear") {
    return {
      status: "clarification", ...fields,
      question: {
        kind: "scope", text: "Does this concern a building, utility, or shared space, or production equipment?",
        options: [
          { id: "facilities", label: "Building, utility, or shared space" },
          { id: "production_equipment", label: "Production equipment" },
        ],
      },
    };
  }
  if (!grounded.issueObservable) {
    return { status: "clarification", ...fields, question: { kind: "text", text: "What did you notice?" } };
  }
  if (grounded.areaCandidateIds.length !== 1) {
    const candidates = grounded.areaCandidateIds.length
      ? reference.areas.filter((area) => grounded.areaCandidateIds.includes(area.id))
      : reference.areas;
    const options = candidates.map((area) => {
      const building = reference.buildings.find((building) => building.id === area.buildingId);
      if (!building) throw new Error(`Reference area ${area.id} has no building.`);
      return { id: area.id, label: areaDisplayName(area.name, building.name), building: building.name };
    });
    return {
      status: "clarification", ...fields,
      question: { kind: "area", text: "Where is the issue?", options },
    };
  }
  return { status: "ready", ...fields };
}

export function groundLandmark(landmark: string | null, employeeTexts: readonly string[]): string | null {
  if (landmark === null || landmark.length > 100) return null;
  const normalize = (value: string) => value.toLowerCase().replace(/\s+/g, " ").trim();
  const normalized = normalize(landmark);
  return normalized && employeeTexts.some((text) => normalize(text).includes(normalized))
    ? landmark.trim() : null;
}

export function groundDraft(draft: AiDraft, reference: ReferenceData): AiDraft {
  const areaCandidateIds = [...new Set(draft.areaCandidateIds)].filter(
    (id) => reference.areas.some((area) => area.id === id),
  );
  const asset = reference.assets.find((asset) => asset.id === draft.assetId);
  return {
    ...draft,
    areaCandidateIds,
    categoryId: reference.categories.some((category) => category.id === draft.categoryId)
      ? draft.categoryId : "other-needs-triage",
    assetId: areaCandidateIds.length === 1 && asset?.areaId === areaCandidateIds[0]
      ? asset.id : null,
  };
}
