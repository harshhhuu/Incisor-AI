import compression from "compression";
import cors from "cors";
import express from "express";
import rateLimit from "express-rate-limit";
import helmet from "helmet";
import { env } from "./config/env.js";
import { bootstrapDatabase } from "./db/seed.js";
import { errorHandler } from "./middleware/errorHandler.js";
import { incidentsRouter } from "./routes/incidents.js";
import { rcaRouter } from "./routes/rca.js";
import { sqlRouter } from "./routes/sql.js";
import { chatRouter, actionsRouter, eventsRouter } from "./routes/chat.js";
import { coralService } from "./services/coral/CoralService.js";
import { anomalyWatcher } from "./services/ai/AnomalyWatcherService.js";
import { coralSyncService } from "./services/coral/CoralSyncService.js";

await bootstrapDatabase();

const app = express();

app.use(helmet());
app.use(
  compression({
    filter: (req, res) => {
      if (req.headers.accept === "text/event-stream" || res.getHeader("content-type") === "text/event-stream") {
        return false;
      }
      return compression.filter(req, res);
    }
  })
);
app.use(express.json({ limit: "1mb" }));
app.use(
  cors({
    origin: env.WEB_ORIGIN,
    credentials: true,
    methods: ["GET", "POST", "DELETE", "OPTIONS"]
  })
);
app.use(
  rateLimit({
    windowMs: env.RATE_LIMIT_WINDOW_MS,
    limit: env.RATE_LIMIT_MAX,
    standardHeaders: "draft-7",
    legacyHeaders: false
  })
);

app.get("/api/connection", (_req, res) => {
  res.json({ local: process.env.INCISOR_OFFLINE === "true" });
});
app.get("/api/health", async (_req, res) => {
  res.json({ ok: true, sources: await coralService.checkSourceHealth() });
});
app.use("/api/incidents", incidentsRouter);
app.use("/api/rca", rcaRouter);
app.use("/api/sql", sqlRouter);
app.use("/api/chat", chatRouter);
app.use("/api/actions", actionsRouter);
app.use("/api/events", eventsRouter);
app.use(errorHandler);

app.listen(env.PORT, process.env.HOST ?? "0.0.0.0", () => {
  console.log(`IncisorAI API listening on :${env.PORT}`);
  // Start background sync from Coral virtual tables automatically
  if (process.env.INCISOR_OFFLINE !== "true") coralSyncService.start();
});
