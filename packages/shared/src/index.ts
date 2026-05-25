import { z } from "zod";

export const incidentIdSchema = z.string().min(3).max(80).regex(/^[a-zA-Z0-9-_:.]+$/);

export const sqlQuerySchema = z.object({
  query: z.string().min(3).max(8000)
});

export const rcaRequestSchema = z.object({
  incidentId: incidentIdSchema,
  correlationData: z.record(z.unknown())
});

export const blockedSqlPattern =
  /\b(insert|update|delete|drop|alter|truncate|create|replace|attach|detach|vacuum|pragma|grant|revoke)\b/i;

export function assertSafeSql(query: string) {
  const normalized = query.trim().replace(/--.*$/gm, "");
  if (!/^select\b/i.test(normalized) && !/^with\b/i.test(normalized)) {
    throw new Error("Only SELECT and WITH queries are allowed.");
  }
  if (blockedSqlPattern.test(normalized)) {
    throw new Error("Destructive or administrative SQL is blocked.");
  }
  if (normalized.split(";").filter(Boolean).length > 1) {
    throw new Error("Only one SQL statement can be executed at a time.");
  }
  return normalized.replace(/;$/, "");
}
