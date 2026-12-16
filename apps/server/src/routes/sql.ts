import { Router } from "express";
import { sqlQuerySchema } from "@incisor/shared";
import { coralService } from "../services/coral/CoralService.js";
import { nlpEngine } from "../services/ai/NlpEngine.js";

export const sqlRouter = Router();

sqlRouter.post("/query", async (req, res, next) => {
  try {
    const { query } = sqlQuerySchema.parse(req.body);
    res.json(await coralService.executeQuery(query, 5000));
  } catch (error) {
    next(error);
  }
});

sqlRouter.get("/schema", async (_req, res, next) => {
  try {
    res.json(await coralService.discoverSchema());
  } catch (error) {
    next(error);
  }
});

sqlRouter.post("/copilot", async (req, res, next) => {
  try {
    const { prompt } = req.body;
    if (typeof prompt !== "string" || !prompt.trim() || prompt.length > 2000) {
      res.status(400).json({ error: "Prompt is required" });
      return;
    }
    const schema = await coralService.schemaForPrompt(prompt);
    const query = await nlpEngine.generateSql(prompt, schema);
    res.json({ query });
  } catch (error) {
    next(error);
  }
});
