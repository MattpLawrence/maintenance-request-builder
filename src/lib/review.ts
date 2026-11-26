import type { AiDraft, InterpretationRequest, Submission } from "./contracts.ts";

export function reviewFromInput(input: InterpretationRequest, draft?: AiDraft): Submission {
  const description = [
    input.description,
    ...input.answers.filter((answer) => answer.kind === "text").map((answer) => answer.value),
  ].join("\n\n");
  return {
    description,
    areaId: draft?.areaCandidateIds[0] ?? "",
    landmark: draft?.landmark ?? null,
    categoryId: draft?.categoryId ?? "other-needs-triage",
    assetId: draft?.assetId ?? null,
    reporterName: "",
    reporterEmail: "",
  };
}
