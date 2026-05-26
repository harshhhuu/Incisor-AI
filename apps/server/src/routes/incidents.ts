import { Router } from "express";
import { incidentIdSchema } from "@incisor/shared";
import { coralService } from "../services/coral/CoralService.js";
import { sqlite } from "../db/client.js";
import crypto from "crypto";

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

// ─── POST /api/incidents/sentry — Live Sentry Webhook Ingestion ──────────────
incidentsRouter.post("/sentry", async (req, res, next) => {
  try {
    const { title, service, severity } = req.body;

    if (!title) {
      res.status(400).json({ error: "title is required" });
      return;
    }

    const id = `sentry-${crypto.randomUUID().slice(0, 8)}`;
    const now = new Date().toISOString();
    const sev = severity ?? "high";
    const svc = service ?? "unknown-service";

    await sqlite.execute({
      sql: `INSERT INTO incidents (id, title, service, severity, status, first_seen, last_seen, occurrences, owner, fingerprint)
            VALUES (?, ?, ?, ?, 'open', ?, ?, 1, 'sentry-webhook', ?)`,
      args: [id, title, svc, sev, now, now, `fp-${id}`]
    });

    // Also create an alert record linked to this incident
    const alertId = `alert-${crypto.randomUUID().slice(0, 8)}`;
    await sqlite.execute({
      sql: `INSERT INTO alerts (id, incident_id, source, title, severity, timestamp, status)
            VALUES (?, ?, 'Sentry', ?, ?, ?, 'triggered')`,
      args: [alertId, id, title, sev, now]
    });

    console.log(`\n${"━".repeat(60)}`);
    console.log(`[Sentry Webhook] 🚨 New incident ingested`);
    console.log(`  ID: ${id}`);
    console.log(`  Title: ${title}`);
    console.log(`  Service: ${svc}`);
    console.log(`  Severity: ${sev}`);
    console.log(`${"━".repeat(60)}\n`);

    res.status(201).json({
      success: true,
      incident: { id, title, service: svc, severity: sev, status: "open", firstSeen: now, lastSeen: now, occurrences: 1 }
    });
  } catch (error) {
    next(error);
  }
});
