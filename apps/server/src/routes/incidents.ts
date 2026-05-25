import { Router } from "express";
import { incidentIdSchema } from "@incisor/shared";
import { coralService } from "../services/coral/CoralService.js";

export const incidentsRouter = Router();

incidentsRouter.get("/", async (_req, res, next) => {
  try {
    res.json(await coralService.listIncidents());
  } catch (error) {
    next(error);
  }
});

incidentsRouter.get("/:id/correlate", async (req, res, next) => {
  try {
    const id = incidentIdSchema.parse(req.params.id);
    res.json(await coralService.correlateIncident(id));
  } catch (error) {
    next(error);
  }
});
