
import { Router } from "express";
import { prisma } from "../config/database";
import { redisConnection } from "../config/redis";

const router = Router();

router.post("/integrations/google/disconnect", async (_req, res) => {
  try {
    await Promise.all([
      redisConnection.del("google:integration"),
      redisConnection.del("google:last_connected_user"),
    ]);

    res.json({ success: true, message: "Google disconnected" });
  } catch (error) {
    console.error("Google disconnect error:", error);
    res.status(500).json({
      success: false,
      message: "Unable to disconnect Google",
    });
  }
});

router.post("/integrations/slack/disconnect", async (_req, res) => {
  try {
    await Promise.all([
      redisConnection.del("slack:bot_token"),
      redisConnection.del("slack:team"),
      redisConnection.del("slack:team_id"),
    ]);

    res.json({ success: true, message: "Slack disconnected" });
  } catch (error) {
    console.error("Slack disconnect error:", error);
    res.status(500).json({
      success: false,
      message: "Unable to disconnect Slack",
    });
  }
});

router.get("/", async (_req, res) => {
  res.set({
    "Cache-Control": "no-store, no-cache, must-revalidate, proxy-revalidate",
    Pragma: "no-cache",
    Expires: "0",
  });

  try {
    let databaseStatus = "Disconnected";

    try {
      await prisma.$queryRaw`SELECT 1`;
      databaseStatus = "Connected";
    } catch {
      databaseStatus = "Disconnected";
    }

    let redisStatus = "Disconnected";

    try {
      await redisConnection.ping();
      redisStatus = "Connected";
    } catch {
      redisStatus = "Disconnected";
    }

    const [
      slackToken,
      slackTeam,
      slackTeamId,
      googleIntegration,
    ] = await Promise.all([
      redisConnection.get("slack:bot_token"),
      redisConnection.get("slack:team"),
      redisConnection.get("slack:team_id"),
      redisConnection.get("google:integration"),
    ]);

    let googleProfile: {
      name: string | null;
      email: string;
      picture: string | null;
    } | null = null;
    if (googleIntegration) {
      try {
        googleProfile = JSON.parse(googleIntegration) as {
          name: string | null;
          email: string;
          picture: string | null;
        };
      } catch (error) {
        console.error("Invalid Google integration profile in Redis:", error);
        await redisConnection.del("google:integration");
      }
    }

    const slackConfigured = Boolean(
      process.env.SLACK_CLIENT_ID &&
      process.env.SLACK_CLIENT_SECRET &&
      process.env.SLACK_REDIRECT_URI
    );
    const slackStatus = slackToken
      ? "Connected"
      : process.env.SLACK_BOT_TOKEN || slackConfigured
        ? "Configured"
        : "Not Configured";

    const googleConfigured = Boolean(
      process.env.GOOGLE_CLIENT_ID &&
      process.env.GOOGLE_CLIENT_SECRET &&
      process.env.GOOGLE_CALLBACK_URL
    );
    const googleStatus = googleProfile
      ? "Connected"
      : googleConfigured
        ? "Configured"
        : "Not Configured";
    const notificationConfigured = Boolean(
      (slackToken || process.env.SLACK_BOT_TOKEN) &&
      process.env.SLACK_CHANNEL_ID
    );

    const senderAccounts = await prisma.senderAccount.findMany({
      select: {
        id: true,
        email: true,
        hourlyLimit: true,
        minIntervalSeconds: true,
        isActive: true,
      },
      orderBy: {
        createdAt: "desc",
      },
    });

    res.json({
      success: true,
      system: {
        backend: "Running",
        database: databaseStatus,
        redis: redisStatus,
        queue: "BullMQ",
        emailProvider: "Ethereal SMTP",
        searchEngine: process.env.ELASTICSEARCH_URL
          ? "Configured"
          : "Not Configured",
      },
      worker: {
        concurrency: Number(process.env.WORKER_CONCURRENCY || 5),
        retryAttempts: 3,
        retryStrategy: "Exponential Backoff",
      },
      scheduling: {
        minimumSenderInterval:
          "Configured separately for each sender",
        idempotency: "Enabled",
        delayedJobs: "Enabled",
      },
      rateLimits: {
        globalHourlyLimit: Number(
          process.env.GLOBAL_HOURLY_LIMIT || 1000
        ),
        window: "UTC calendar hour",
        onLimit: "Email jobs are rescheduled after the current hourly window",
      },
      integrations: {
        slack: slackStatus,
        slackWorkspace: slackToken ? slackTeam : null,
        slackTeamId: slackToken ? slackTeamId : null,
        notifications: notificationConfigured ? "Active" : "Not Active",
        google: googleStatus,
        googleProfile,
      },
      senderAccounts,
    });
  } catch (error) {
    console.error("Settings API error:", error);

    res.status(500).json({
      success: false,
      message: "Unable to fetch application settings",
    });
  }
});

export default router;
