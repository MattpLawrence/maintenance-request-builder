import { z } from "zod";

export const descriptionSchema = z.string().trim().min(1, "Describe the issue.").max(1_000);
const idSchema = z.string().min(1);

export const aiDraftSchema = z.strictObject({
  requestType: z.enum(["report", "report_with_help_request", "not_a_report"]),
  scope: z.enum(["facilities", "production_equipment", "unclear"]),
  issueObservable: z.boolean(),
  buildingId: idSchema.nullable(),
  areaCandidateIds: z.array(idSchema),
  landmark: z.string().nullable(),
  categoryId: idSchema.nullable(),
  assetId: idSchema.nullable(),
});

export const answerSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("text"), value: z.string().trim().min(1).max(300) }),
  z.strictObject({ kind: z.literal("scope"), value: z.enum(["facilities", "production_equipment"]) }),
  z.strictObject({ kind: z.literal("area"), value: idSchema.max(300) }),
  z.strictObject({ kind: z.literal("building"), value: idSchema.max(300) }),
]);

export const interpretationRequestSchema = z.strictObject({
  description: descriptionSchema,
  answers: z.array(answerSchema),
  draft: aiDraftSchema.optional(),
}).superRefine((value, context) => {
  const latest = value.answers.at(-1);
  if (latest && latest.kind !== "text" && !value.draft) {
    context.addIssue({ code: "custom", path: ["draft"], message: "A draft is required for a button answer." });
  }
});

export const questionSchema = z.discriminatedUnion("kind", [
  z.strictObject({
    kind: z.literal("scope"),
    text: z.string(),
    options: z.array(z.strictObject({
      id: z.enum(["facilities", "production_equipment"]),
      label: z.string(),
    })),
  }),
  z.strictObject({ kind: z.literal("text"), text: z.string() }),
  z.strictObject({
    kind: z.literal("building"),
    text: z.string(),
    options: z.array(z.strictObject({ id: idSchema, label: z.string() })),
  }),
  z.strictObject({
    kind: z.literal("area"),
    text: z.string(),
    options: z.array(z.strictObject({ id: idSchema, label: z.string(), building: z.string() })),
  }),
]);

const resultFields = { draft: aiDraftSchema, helpRequestNote: z.boolean() };
export const interpretationResponseSchema = z.discriminatedUnion("status", [
  z.strictObject({ status: z.literal("ready"), ...resultFields }),
  z.strictObject({ status: z.literal("clarification"), ...resultFields, question: questionSchema }),
  z.strictObject({ status: z.literal("not_a_report"), ...resultFields, message: z.string() }),
  z.strictObject({ status: z.literal("out_of_scope"), ...resultFields, message: z.string() }),
  z.strictObject({ status: z.literal("error"), code: z.literal("AI_UNAVAILABLE"), message: z.string() }),
]);

export const submissionSchema = z.strictObject({
  description: descriptionSchema,
  areaId: idSchema,
  landmark: z.string().trim().max(100).nullable(),
  categoryId: idSchema,
  assetId: idSchema.nullable(),
  reporterName: z.string().trim().min(1, "Enter your name."),
  reporterEmail: z.string().trim().pipe(z.email("Enter a valid email address.")),
});

export const storedRequestSchema = submissionSchema.extend({
  id: z.number().int().positive(),
  displayId: z.string().regex(/^WO-\d{6,}$/),
  createdAt: z.iso.datetime(),
});

export type AiDraft = z.infer<typeof aiDraftSchema>;
export type Answer = z.infer<typeof answerSchema>;
export type InterpretationRequest = z.infer<typeof interpretationRequestSchema>;
export type InterpretationResponse = z.infer<typeof interpretationResponseSchema>;
export type Submission = z.infer<typeof submissionSchema>;
export type StoredRequest = z.infer<typeof storedRequestSchema>;
export type FieldErrors = Record<string, string[]>;

export const referenceDataSchema = z.strictObject({
  buildings: z.array(z.strictObject({ id: idSchema, name: z.string() })),
  areas: z.array(z.strictObject({ id: idSchema, buildingId: idSchema, name: z.string(), aliases: z.array(z.string()) })),
  assets: z.array(z.strictObject({
    id: idSchema, areaId: idSchema, name: z.string(), assetType: z.string(), aliases: z.array(z.string()),
  })),
  categories: z.array(z.strictObject({ id: idSchema, name: z.string(), description: z.string() })),
});

export const savedRequestResponseSchema = z.strictObject({ request: storedRequestSchema });
export const requestListResponseSchema = z.strictObject({ requests: z.array(storedRequestSchema) });
export const apiErrorSchema = z.object({
  error: z.object({
    code: z.string(),
    message: z.string().optional(),
    fieldErrors: z.record(z.string(), z.array(z.string())).optional(),
  }),
});
