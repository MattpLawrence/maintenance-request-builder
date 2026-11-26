import { expect, it } from "vitest";
import { submissionSchema } from "./contracts.ts";
import { reviewFromInput } from "./review.ts";

it("preserves free-text clarification details in review without silently truncating", () => {
  const review = reviewFromInput({
    description: "x".repeat(1_000), answers: [{ kind: "text", value: "The faucet is leaking." }],
  });
  expect(review.description).toBe(`${"x".repeat(1_000)}\n\nThe faucet is leaking.`);
  const result = submissionSchema.safeParse({
    ...review, areaId: "area-b-restroom", reporterName: "Demo", reporterEmail: "demo@example.com",
  });
  expect(result.success).toBe(false);
  if (!result.success) expect(result.error.issues.some((issue) => issue.path[0] === "description")).toBe(true);
});

it("opens manual review with no selected area or asset and a triage category", () => {
  expect(reviewFromInput({ description: "The faucet is leaking.", answers: [] })).toMatchObject({
    description: "The faucet is leaking.", areaId: "", categoryId: "other-needs-triage", assetId: null,
  });
});

it("leaves the landmark blank even when AI supplies a grounded excerpt", () => {
  const description = "The Building B restroom faucet is leaking by the lockers.";
  expect(reviewFromInput({ description, answers: [] }, {
    requestType: "report", scope: "facilities", issueObservable: true,
    buildingId: "bldg-b", areaCandidateIds: ["area-b-restroom"],
    landmark: "by the lockers", categoryId: "plumbing", assetId: "asset-b-restroom-faucet",
  })).toMatchObject({
    description, areaId: "area-b-restroom", landmark: null,
    categoryId: "plumbing", assetId: "asset-b-restroom-faucet",
  });
});
