import { expect, it } from "vitest";
import { interpretationRequestSchema, submissionSchema } from "./contracts.ts";

it("rejects blank and over-limit descriptions and clarification answers", () => {
  for (const description of [" ", "x".repeat(1_001)]) {
    expect(interpretationRequestSchema.safeParse({ description, answers: [] }).success).toBe(false);
  }
  expect(interpretationRequestSchema.safeParse({
    description: "Sink is leaking.", answers: [{ kind: "text", value: "x".repeat(301) }],
  }).success).toBe(false);
  expect(interpretationRequestSchema.safeParse({
    description: "x".repeat(1_000), answers: [{ kind: "text", value: "x".repeat(300) }],
  }).success).toBe(true);
});

it("rejects reporter fields and arbitrary extra fields on interpretation input", () => {
  for (const extra of [{ reporterName: "Synthetic Reporter" }, { reporterEmail: "demo@example.com" }]) {
    expect(interpretationRequestSchema.safeParse({
      description: "Sink is leaking.", answers: [], ...extra,
    }).success).toBe(false);
  }
  expect(interpretationRequestSchema.safeParse({
    description: "Sink is leaking.", answers: [
      { kind: "text", value: "Building B", reporterEmail: "demo@example.com" },
    ],
  }).success).toBe(false);
});

it("also enforces the description limit on submission", () => {
  expect(submissionSchema.safeParse({
    description: "x".repeat(1_001),
    areaId: "area-b-restroom", landmark: null, categoryId: "plumbing", assetId: null,
    reporterName: "Synthetic Reporter", reporterEmail: "demo@example.com",
  }).success).toBe(false);
});
