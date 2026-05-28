import { Router } from "express";
import { rcaRequestSchema } from "@incisor/shared";
import { nlpEngine } from "../services/ai/NlpEngine.js";

export const rcaRouter = Router();

rcaRouter.post("/generate", async (req, res, next) => {
  try {
    const body = rcaRequestSchema.parse(req.body);
    res.setHeader("Content-Type", "text/markdown; charset=utf-8");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("X-Accel-Buffering", "no");

    for await (const chunk of nlpEngine.generateRca(body.correlationData as never)) {
      res.write(chunk);
    }
    res.end();
  } catch (error) {
    next(error);
  }
});
