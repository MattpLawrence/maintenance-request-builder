import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { openDatabase } from "../../../db/connection.ts";
import { seedReferenceData } from "../../../db/seed-data.ts";
import { AiUnavailableError, interpretWithAi } from "../../../lib/ai.ts";
import { interpretationResponseSchema, type AiDraft } from "../../../lib/contracts.ts";
import { POST } from "./route.ts";

vi.mock("../../../lib/ai.ts", async (importOriginal) => {
  const original = await importOriginal<typeof import("../../../lib/ai.ts")>();
  return { ...original, interpretWithAi: vi.fn() };
});

let directory: string;
const draft: AiDraft = {
  requestType: "report", scope: "facilities", issueObservable: true,
  buildingId: "bldg-b", areaCandidateIds: ["area-b-restroom"], landmark: "by the lockers",
  categoryId: "plumbing", assetId: "asset-b-restroom-faucet",
};
const input = {
  description: "The restroom faucet in Building B is leaking by the lockers.", answers: [],
};

beforeEach(() => {
  directory = mkdtempSync(join(tmpdir(), "workorders-interpret-"));
  const path = join(directory, "requests.sqlite");
  vi.stubEnv("OPENAI_API_KEY", "synthetic-test-key");
  vi.stubEnv("OPENAI_MODEL", "synthetic-test-model");
  vi.stubEnv("ALLOWED_EMAIL_DOMAINS", "example.com");
  vi.stubEnv("EMERGENCY_NOTICE_TEXT", "Follow site emergency procedures.");
  vi.stubEnv("DATABASE_PATH", path);
  const { db, sqlite } = openDatabase(path);
  migrate(db, { migrationsFolder: "drizzle" });
  seedReferenceData(db);
  sqlite.close();
  vi.mocked(interpretWithAi).mockReset().mockResolvedValue(draft);
});

afterEach(() => {
  vi.unstubAllEnvs();
  rmSync(directory, { recursive: true });
});

function request(body: unknown) {
  return new Request("http://localhost/api/interpret", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
  });
}

it.each([
  [{}, "ready"],
  [{ areaCandidateIds: [] }, "clarification"],
  [{ requestType: "not_a_report" }, "not_a_report"],
  [{ scope: "production_equipment" }, "out_of_scope"],
] satisfies [Partial<AiDraft>, string][])("returns validated interpretation states", async (changes, status) => {
  vi.mocked(interpretWithAi).mockResolvedValue({ ...draft, ...changes });
  const response = await POST(request(input));
  expect(response.status).toBe(200);
  const result = interpretationResponseSchema.parse(await response.json());
  expect(result.status).toBe(status);
  expect(interpretWithAi).toHaveBeenCalledTimes(1);
});

it("grounds unknown identifiers, cross-area assets, and invented landmarks", async () => {
  vi.mocked(interpretWithAi).mockResolvedValue({
    ...draft, areaCandidateIds: ["area-b-restroom", "invented-area"],
    categoryId: "invented-category", assetId: "asset-a-restroom-faucet", landmark: "invented landmark",
  });
  const response = await POST(request(input));
  expect(await response.json()).toMatchObject({
    status: "ready",
    draft: { areaCandidateIds: ["area-b-restroom"], categoryId: "other-needs-triage", assetId: null, landmark: null },
  });
});

it("maps AI failure to a 503 AI_UNAVAILABLE response without a partial draft", async () => {
  vi.mocked(interpretWithAi).mockRejectedValue(new AiUnavailableError("Retry or continue manually."));
  const response = await POST(request(input));
  expect(response.status).toBe(503);
  expect(await response.json()).toEqual({
    status: "error", code: "AI_UNAVAILABLE", message: "Retry or continue manually.",
  });
});

it.each([
  { ...input, reporterName: "Synthetic Reporter" },
  { ...input, reporterEmail: "demo@example.com" },
  { ...input, description: "x".repeat(1_001) },
  { ...input, answers: [{ kind: "text", value: "x".repeat(301) }] },
])("rejects invalid input before any AI call", async (invalid) => {
  const response = await POST(request(invalid));
  expect(response.status).toBe(400);
  expect(interpretWithAi).not.toHaveBeenCalled();
});

it("uses a supplied area button answer without calling AI", async () => {
  const response = await POST(request({
    ...input,
    draft: { ...draft, areaCandidateIds: [], assetId: null },
    answers: [{ kind: "area", value: "area-b-restroom" }],
  }));
  expect(await response.json()).toMatchObject({ status: "ready", draft: { areaCandidateIds: ["area-b-restroom"] } });
  expect(interpretWithAi).not.toHaveBeenCalled();
});

it.each([
  [{ kind: "building", value: "bldg-c" }, "bldg-c", "clarification", []],
  [{ kind: "text", value: "bldg c" }, "bldg-c", "clarification", []],
])("resolves building choices and typed aliases without AI", async (answer, buildingId, status, areaCandidateIds) => {
  const response = await POST(request({
    ...input, draft: { ...draft, buildingId: null, areaCandidateIds: [], assetId: null }, answers: [answer],
  }));
  expect(response.status).toBe(200);
  expect(await response.json()).toMatchObject({
    status, draft: { buildingId, areaCandidateIds }, question: { kind: "area" },
  });
  expect(interpretWithAi).not.toHaveBeenCalled();
});

it.each([
  [{ kind: "text", value: "washroom" }, "area-b-restroom"],
  [{ kind: "text", value: "Other" }, "area-b-main"],
])("resolves typed room aliases and explicit general area without AI", async (answer, areaId) => {
  const response = await POST(request({
    ...input, draft: { ...draft, areaCandidateIds: [], assetId: null }, answers: [answer],
  }));
  expect(response.status).toBe(200);
  expect(await response.json()).toMatchObject({ status: "ready", draft: { areaCandidateIds: [areaId] } });
  expect(interpretWithAi).not.toHaveBeenCalled();
});

it("retains a selected building when unresolved free text needs one AI call", async () => {
  vi.mocked(interpretWithAi).mockResolvedValue({ ...draft, buildingId: null, areaCandidateIds: [], assetId: null });
  const updated = {
    ...input, draft: { ...draft, areaCandidateIds: [], assetId: null },
    answers: [{ kind: "building", value: "bldg-b" }, { kind: "text", value: "near room ZX-999" }],
  };
  const response = await POST(request(updated));
  expect(await response.json()).toMatchObject({
    status: "clarification", draft: { buildingId: "bldg-b" }, question: { kind: "area" },
  });
  expect(interpretWithAi).toHaveBeenCalledExactlyOnceWith(updated, expect.any(Object), expect.any(Object));
});

it("rejects unoffered and mismatched answers without calling AI", async () => {
  const response = await POST(request({
    ...input, draft: { ...draft, areaCandidateIds: [] }, answers: [{ kind: "area", value: "area-c-restroom" }],
  }));
  expect(response.status).toBe(400);
  expect(await response.json()).toMatchObject({ error: { code: "INVALID_INPUT", fieldErrors: { answers: expect.any(Array) } } });
  expect(interpretWithAi).not.toHaveBeenCalled();
});

it("uses a production-equipment scope answer without calling AI", async () => {
  const response = await POST(request({
    ...input, draft: { ...draft, scope: "unclear" },
    answers: [{ kind: "scope", value: "production_equipment" }],
  }));
  expect(await response.json()).toMatchObject({ status: "out_of_scope" });
  expect(interpretWithAi).not.toHaveBeenCalled();
});

it("calls AI once for a new free-text answer with the prior description and answers", async () => {
  const updated = { ...input, answers: [{ kind: "text", value: "The faucet is dripping." }] };
  await POST(request(updated));
  expect(interpretWithAi).toHaveBeenCalledTimes(1);
  expect(interpretWithAi).toHaveBeenCalledWith(updated, expect.any(Object), expect.any(Object));
});

it("rejects malformed JSON explicitly", async () => {
  const response = await POST(new Request("http://localhost/api/interpret", { method: "POST", body: "{" }));
  expect(response.status).toBe(400);
  expect(interpretWithAi).not.toHaveBeenCalled();
});
