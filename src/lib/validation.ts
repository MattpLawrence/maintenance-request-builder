import { z } from "zod";
import { submissionSchema, type FieldErrors } from "./contracts.ts";
import type { ReferenceData } from "../db/reference-data.ts";

export function reporterSchema(allowedDomains: readonly string[]) {
  return submissionSchema.pick({ reporterName: true, reporterEmail: true }).refine(
    ({ reporterEmail }) => /^[a-z0-9._%+-]+@example\.com$/i.test(reporterEmail),
    { path: ["reporterEmail"], message: "Use an @example.com email address." },
  ).superRefine(
    ({ reporterEmail }, context) => {
      const domain = reporterEmail.slice(reporterEmail.lastIndexOf("@") + 1).toLowerCase();
      if (!allowedDomains.some((allowed) => allowed.toLowerCase() === domain)) {
        context.addIssue({
          code: "custom",
          path: ["reporterEmail"],
          message: "A company email address on an allowed domain is required.",
        });
      }
    },
  );
}

export function toFieldErrors(error: z.ZodError): FieldErrors {
  const fields: FieldErrors = {};
  for (const issue of error.issues) {
    const field = String(issue.path[0] ?? "_form");
    (fields[field] ??= []).push(issue.message);
  }
  return fields;
}

export function validateSubmission(input: unknown, reference: ReferenceData, allowedDomains: readonly string[]) {
  return submissionSchema.superRefine((submission, context) => {
      const reporter = reporterSchema(allowedDomains).safeParse({
        reporterName: submission.reporterName, reporterEmail: submission.reporterEmail,
      });
      if (!reporter.success) {
        for (const issue of reporter.error.issues) {
          context.addIssue({ code: "custom", path: issue.path, message: issue.message });
        }
      }
      if (!reference.areas.some((area) => area.id === submission.areaId)) {
        context.addIssue({ code: "custom", path: ["areaId"], message: "Choose a recognized area." });
      }
      if (!reference.categories.some((category) => category.id === submission.categoryId)) {
        context.addIssue({ code: "custom", path: ["categoryId"], message: "Choose a supported category." });
      }
      if (submission.assetId !== null) {
        const asset = reference.assets.find((asset) => asset.id === submission.assetId);
        if (!asset || asset.areaId !== submission.areaId) {
          context.addIssue({
            code: "custom", path: ["assetId"],
            message: "Choose an asset in the selected area, or choose I don't know.",
          });
        }
      }
  }).safeParse(input);
}
