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
import { coralService } from "./services/coral/CoralService.js";

await bootstrapDatabase();

const app = express();

app.use(helmet());
app.use(compression());
app.use(express.json({ limit: "1mb" }));
app.use(
  cors({
    origin: env.WEB_ORIGIN,
    credentials: true,
    methods: ["GET", "POST", "OPTIONS"]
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

app.get("/api/health", async (_req, res) => {
  res.json({ ok: true, sources: await coralService.checkSourceHealth() });
});
app.use("/api/incidents", incidentsRouter);
app.use("/api/rca", rcaRouter);
app.use("/api/sql", sqlRouter);
app.use(errorHandler);

app.listen(env.PORT, () => {
  console.log(`IncisorAI API listening on :${env.PORT}`);
});
