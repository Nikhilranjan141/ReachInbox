
import "dotenv/config";
import express from "express";
import cors from "cors";
import { prisma } from "../config/database";
import emailRoutes from "../routes/email.routes";
import { createBullBoard } from "@bull-board/api";
import { BullMQAdapter } from "@bull-board/api/bullMQAdapter";
import { ExpressAdapter } from "@bull-board/express";
import { emailQueue } from "../queues/email.queue";
import { connectElasticsearch } from "../config/elasticsearch";
import slackRoutes from "../routes/slack.routes";
import authRoutes from "../routes/auth.routes";
import settingsRoutes from "../routes/settings.routes";

const app = express();

const serverAdapter = new ExpressAdapter();

serverAdapter.setBasePath("/admin/queues");

createBullBoard({
  queues: [new BullMQAdapter(emailQueue)],
  serverAdapter,
});

app.use(
  cors({
    origin: process.env.FRONTEND_URL || "https://reachinbox-1bg2.onrender.com",
    credentials: true,
  })
);
app.use(express.json());
app.use("/api/emails", emailRoutes);
app.use("/api/slack", slackRoutes);
app.use("/admin/queues", serverAdapter.getRouter());
app.use("/api/auth", authRoutes);
app.use("/api/settings", settingsRoutes);

app.get("/", (_req, res) => {
  res.json({
    message: "ReachInbox API is running!",
  });
});

app.get("/api/health", async (_req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;

    res.json({
      success: true,
      message: "Database connected successfully!",
    });
  } catch (error) {
    console.error(error);

    res.status(500).json({
      success: false,
      message: "Database connection failed",
    });
  }
});

connectElasticsearch();

const PORT = 5000;

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});
