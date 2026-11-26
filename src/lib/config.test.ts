import { describe, expect, it } from "vitest";
import { loadConfig } from "./config.ts";

const environment = {
  OPENAI_API_KEY: "synthetic-test-key",
  OPENAI_MODEL: "synthetic-test-model",
  ALLOWED_EMAIL_DOMAINS: "EXAMPLE.COM, plant.example.com",
  EMERGENCY_NOTICE_TEXT: "Follow site emergency procedures.",
  DATABASE_PATH: ":memory:",
};

describe("configuration", () => {
  it.each(Object.keys(environment))("identifies missing %s without revealing secrets", (key) => {
    const invalid: Record<string, string | undefined> = { ...environment };
    delete invalid[key];
    expect(() => loadConfig(invalid)).toThrow(key);
    expect(() => loadConfig(invalid)).not.toThrow("synthetic-test-key");
  });

  it("normalizes domains and rejects empty domain entries", () => {
    expect(loadConfig(environment).ALLOWED_EMAIL_DOMAINS).toEqual([
      "example.com", "plant.example.com",
    ]);
    expect(() => loadConfig({ ...environment, ALLOWED_EMAIL_DOMAINS: "example.com," }))
      .toThrow("ALLOWED_EMAIL_DOMAINS");
    expect(() => loadConfig({ ...environment, ALLOWED_EMAIL_DOMAINS: "demo@example.com" }))
      .toThrow("ALLOWED_EMAIL_DOMAINS");
  });
});
