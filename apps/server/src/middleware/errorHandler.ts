import { ZodError } from "zod";
import type { ErrorRequestHandler } from "express";

export const errorHandler: ErrorRequestHandler = (error, _req, res, _next) => {
  if (error instanceof ZodError) { res.status(400).json({error: error.issues[0]?.message}); return; }
  const message = error instanceof Error ? error.message : "Unexpected server error";
  const status = message.includes("not found") ? 404 : message.includes("blocked") || message.includes("allowed") ? 400 : 500;
  res.status(status).json({ error: message });
};
