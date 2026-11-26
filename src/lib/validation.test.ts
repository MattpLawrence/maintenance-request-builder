import { expect, it } from "vitest";
import { reporterSchema, toFieldErrors, validateSubmission } from "./validation.ts";
import { buildings, areas, assets, categories } from "../db/seed-data.ts";

const reporter = { reporterName: "Synthetic Reporter", reporterEmail: "demo@example.com" };

it.each([
  [{ ...reporter, reporterName: " " }, "reporterName"],
  [{ ...reporter, reporterEmail: "not-an-email" }, "reporterEmail"],
  [{ ...reporter, reporterEmail: "demo@gmail.com" }, "reporterEmail"],
  [{ ...reporter, reporterEmail: "demo@fakeexample.com" }, "reporterEmail"],
])("rejects invalid reporter input with field errors", (input, field) => {
  const result = reporterSchema(["example.com"]).safeParse(input);
  expect(result.success).toBe(false);
  if (!result.success) expect(toFieldErrors(result.error)[field]).not.toHaveLength(0);
});

const reference = { buildings, areas, assets, categories };
const submission = {
  description: "The Building B restroom faucet is leaking.",
  areaId: "area-b-restroom",
  landmark: null,
  categoryId: "plumbing",
  assetId: "asset-b-restroom-faucet",
  ...reporter,
};

it.each([
  [{ areaId: "invented-area" }, "areaId"],
  [{ categoryId: "invented-category" }, "categoryId"],
  [{ assetId: "invented-asset" }, "assetId"],
  [{ assetId: "asset-a-restroom-faucet" }, "assetId"],
  [{ reporterEmail: "demo@gmail.com" }, "reporterEmail"],
])("rejects invalid submitted selections with field errors", (change, field) => {
  const result = validateSubmission({ ...submission, ...change }, reference, ["example.com"]);
  expect(result.success).toBe(false);
  if (!result.success) expect(toFieldErrors(result.error)[field]).toBeDefined();
});

it("accepts grounded requests with or without optional details", () => {
  expect(validateSubmission(submission, reference, ["example.com"]).success).toBe(true);
  expect(validateSubmission({
    ...submission, assetId: null, landmark: null, categoryId: "other-needs-triage",
  }, reference, ["example.com"]).success).toBe(true);
});

it("accepts and trims a name and mixed-case allowed company email", () => {
  expect(reporterSchema(["EXAMPLE.COM"]).parse({
    reporterName: " Synthetic Reporter ", reporterEmail: " Demo@ExAmPlE.CoM ",
  })).toEqual({ reporterName: "Synthetic Reporter", reporterEmail: "Demo@ExAmPlE.CoM" });
});

it("allows any valid example.com reporter address but not other configured domains", () => {
  expect(reporterSchema(["example.com"]).safeParse({
    ...reporter, reporterEmail: "another.person+demo@example.com",
  }).success).toBe(true);
  const result = reporterSchema(["plant.example.com"]).safeParse({
    ...reporter, reporterEmail: "demo@plant.example.com",
  });
  expect(result.success).toBe(false);
  if (!result.success) expect(toFieldErrors(result.error).reporterEmail).toContain("Use an @example.com email address.");
});
