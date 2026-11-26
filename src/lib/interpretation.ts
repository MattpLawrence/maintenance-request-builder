import type { ReferenceData } from "../db/reference-data.ts";
import type { AiDraft, Answer, InterpretationResponse } from "./contracts.ts";
import { areaDisplayName } from "./area-label.ts";

export class InvalidAnswerError extends Error {}

export function applyButtonAnswer(
  draft: AiDraft, answer: Exclude<Answer, { kind: "text" }>, reference: ReferenceData,
): AiDraft {
  const current = decideClarification(draft, reference);
  if (current.status !== "clarification" || current.question.kind === "text" || current.question.kind !== answer.kind) {
    throw new InvalidAnswerError("This answer does not match the current clarification question.");
  }
  if (!current.question.options.some((option) => option.id === answer.value)) {
    throw new InvalidAnswerError("Choose one of the offered recognized options.");
  }
  if (answer.kind === "scope") return groundDraft({ ...current.draft, scope: answer.value }, reference);
  if (answer.kind === "building") {
    return groundDraft({ ...current.draft, buildingId: answer.value }, reference);
  }
  return groundDraft({ ...current.draft, areaCandidateIds: [answer.value] }, reference);
}

const normalizeText = (value: string) => value.toLowerCase().replace(/\s+/g, " ").trim();

export function matchTextAnswer(
  draft: AiDraft, text: string, reference: ReferenceData,
): Exclude<Answer, { kind: "text" }> | null {
  const current = decideClarification(draft, reference);
  if (current.status !== "clarification" || current.question.kind === "text") return null;
  const question = current.question;
  const matches = question.options.filter((option) => {
    let names = [option.label];
    if (question.kind === "building") {
      const building = reference.buildings.find((building) => building.id === option.id);
      names = names.concat(reference.areas.filter((area) =>
        area.buildingId === building?.id && area.name === building.name).flatMap((area) => area.aliases));
    } else if (question.kind === "area") {
      const area = reference.areas.find((area) => area.id === option.id);
      names = names.concat(option.label === "Other / general area"
        ? ["other", "general area"] : area?.aliases ?? []);
    } else {
      names.push(option.id.replaceAll("_", " "));
    }
    return names.some((name) => normalizeText(name) === normalizeText(text));
  });
  if (matches.length !== 1) return null;
  const value = matches[0].id;
  if (question.kind === "scope") {
    return value === "facilities" || value === "production_equipment" ? { kind: "scope", value } : null;
  }
  return { kind: question.kind, value };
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
  if (!grounded.buildingId) {
    const candidateBuildings = reference.areas.filter((area) => grounded.areaCandidateIds.includes(area.id))
      .map((area) => area.buildingId);
    return {
      status: "clarification", ...fields,
      question: {
        kind: "building", text: "What building is this in?",
        options: reference.buildings.filter((building) =>
          !candidateBuildings.length || candidateBuildings.includes(building.id))
          .map((building) => ({ id: building.id, label: building.name })),
      },
    };
  }
  if (grounded.areaCandidateIds.length === 1) return { status: "ready", ...fields };
  const building = reference.buildings.find((building) => building.id === grounded.buildingId);
  if (!building) throw new Error("The grounded building is missing from reference data.");
  const options = reference.areas.filter((area) => area.buildingId === building.id &&
    (!grounded.areaCandidateIds.length || grounded.areaCandidateIds.includes(area.id) || area.name === building.name))
    .map((area) => ({
      id: area.id, label: areaDisplayName(area.name, building.name), building: building.name,
    }));
  return {
    status: "clarification", ...fields,
    question: { kind: "area", text: "What room or area is this in?", options },
  };
}

export function groundLandmark(landmark: string | null, employeeTexts: readonly string[]): string | null {
  if (landmark === null || landmark.length > 100) return null;
  const normalized = normalizeText(landmark);
  return normalized && employeeTexts.some((text) => normalizeText(text).includes(normalized))
    ? landmark.trim() : null;
}

export function groundDraft(draft: AiDraft, reference: ReferenceData): AiDraft {
  let buildingId = reference.buildings.some((building) => building.id === draft.buildingId)
    ? draft.buildingId : null;
  const areaCandidateIds = [...new Set(draft.areaCandidateIds)].filter(
    (id) => reference.areas.some((area) => area.id === id && (!buildingId || area.buildingId === buildingId)),
  );
  const candidateBuildings = new Set(reference.areas.filter((area) => areaCandidateIds.includes(area.id))
    .map((area) => area.buildingId));
  if (!buildingId && candidateBuildings.size === 1) buildingId = [...candidateBuildings][0];
  const asset = reference.assets.find((asset) => asset.id === draft.assetId);
  return {
    ...draft,
    buildingId,
    areaCandidateIds,
    categoryId: reference.categories.some((category) => category.id === draft.categoryId)
      ? draft.categoryId : "other-needs-triage",
    assetId: areaCandidateIds.length === 1 && asset?.areaId === areaCandidateIds[0]
      ? asset.id : null,
  };
}
