import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { openDatabase } from "../../../db/connection.ts";
import { seedReferenceData } from "../../../db/seed-data.ts";
import { storedRequestSchema } from "../../../lib/contracts.ts";
import * as collection from "./route.ts";
import * as detail from "./[id]/route.ts";

let directory: string;
let path: string;
const submission = {
  description: "The Building B restroom faucet leaks.",
  areaId: "area-b-restroom", categoryId: "plumbing", assetId: "asset-b-restroom-faucet",
  landmark: null, reporterName: "Synthetic Reporter", reporterEmail: "demo@example.com",
};

beforeEach(() => {
  directory = mkdtempSync(join(tmpdir(), "workorders-requests-"));
  path = join(directory, "requests.sqlite");
  for (const [key, value] of Object.entries({
    OPENAI_API_KEY: "synthetic-test-key", OPENAI_MODEL: "gpt-4.1-mini",
    ALLOWED_EMAIL_DOMAINS: "example.com", EMERGENCY_NOTICE_TEXT: "Follow site emergency procedures.",
    DATABASE_PATH: path,
  })) vi.stubEnv(key, value);
  const { db, sqlite } = openDatabase(path);
  migrate(db, { migrationsFolder: "drizzle" });
  seedReferenceData(db);
  sqlite.close();
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  rmSync(directory, { recursive: true });
});

function request(input: unknown) {
  return new Request("http://localhost/api/requests", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(input),
  });
}

it("saves a validated request and returns its display identifier and optional fields", async () => {
  const response = await collection.POST(request({ ...submission, assetId: null }));
  expect(response.status).toBe(201);
  const body = await response.json();
  const saved = storedRequestSchema.parse(body.request);
  expect(saved.displayId).toBe("WO-000001");
  expect(saved.assetId).toBeNull();
  const found = await detail.GET(new Request("http://localhost"), { params: Promise.resolve({ id: saved.displayId }) });
  expect(await found.json()).toEqual({ request: saved });
});

it.each([
  [{ description: " " }, "description"],
  [{ reporterName: " " }, "reporterName"],
  [{ reporterEmail: "invalid" }, "reporterEmail"],
  [{ reporterEmail: "demo@gmail.com" }, "reporterEmail"],
  [{ areaId: "unknown" }, "areaId"],
  [{ categoryId: "unknown" }, "categoryId"],
  [{ assetId: "unknown" }, "assetId"],
  [{ assetId: "asset-a-restroom-faucet" }, "assetId"],
])("rejects invalid input with field-level errors and saves nothing", async (changes, field) => {
  const response = await collection.POST(request({ ...submission, ...changes }));
  expect(response.status).toBe(400);
  expect((await response.json()).error.fieldErrors[field]).toBeDefined();
  expect(await (await collection.GET()).json()).toEqual({ requests: [] });
});

it("surfaces a database write failure without returning a success receipt", async () => {
  const { sqlite } = openDatabase(path);
  sqlite.exec("CREATE TRIGGER reject_save BEFORE INSERT ON requests BEGIN SELECT RAISE(ABORT, 'synthetic failure'); END;");
  sqlite.close();
  vi.spyOn(console, "error").mockImplementation(() => {});
  const response = await collection.POST(request(submission));
  expect(response.status).toBe(500);
  expect(await response.json()).toMatchObject({ error: { code: "SAVE_FAILED" } });
  expect(console.error).toHaveBeenCalled();
});

it("lists zero or multiple requests newest first, including equal-timestamp ties", async () => {
  expect(await (await collection.GET()).json()).toEqual({ requests: [] });
  await collection.POST(request(submission));
  await collection.POST(request({ ...submission, description: "The second leak." }));
  const { sqlite } = openDatabase(path);
  sqlite.exec("UPDATE requests SET created_at = '2026-11-25T12:00:00.000Z'");
  sqlite.close();
  const body = await (await collection.GET()).json();
  expect(body.requests.map((item: { displayId: string }) => item.displayId)).toEqual(["WO-000002", "WO-000001"]);
});

it.each(["999", "WO-999999", "invalid", "0"])("returns an explicit 404 for an unknown ID", async (id) => {
  const response = await detail.GET(new Request("http://localhost"), { params: Promise.resolve({ id }) });
  expect(response.status).toBe(404);
  expect(await response.json()).toMatchObject({ error: { code: "NOT_FOUND" } });
});

it("offers creation and reads only, with no update or delete route handlers", () => {
  for (const routes of [collection, detail]) {
    expect(Object.keys(routes)).not.toEqual(expect.arrayContaining(["PATCH"]));
    expect(Object.keys(routes)).not.toEqual(expect.arrayContaining(["PUT"]));
    expect(Object.keys(routes)).not.toEqual(expect.arrayContaining(["DELETE"]));
  }
});
