import { z } from "zod";

const required = z.string().trim().min(1, "Required environment variable is missing");
const environmentSchema = z.object({
  OPENAI_API_KEY: required,
  OPENAI_MODEL: required,
  ALLOWED_EMAIL_DOMAINS: required.transform((value) =>
    value.split(",").map((domain) => domain.trim().toLowerCase()),
  ).pipe(z.array(z.string().regex(
    /^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/,
    "Use comma-separated email domains",
  )).min(1)),
  EMERGENCY_NOTICE_TEXT: required,
  DATABASE_PATH: required,
});

export type Config = z.infer<typeof environmentSchema>;

export function loadConfig(environment: Record<string, string | undefined> = process.env): Config {
  const result = environmentSchema.safeParse(environment);
  if (!result.success) {
    throw new Error(`Invalid configuration: ${result.error.issues.map(
      (issue) => `${issue.path.join(".")}: ${issue.message}`,
    ).join("; ")}`);
  }
  return result.data;
}
