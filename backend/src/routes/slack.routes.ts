
import { Router } from "express";
import { randomBytes } from "crypto";
import { redisConnection } from "../config/redis";
import { sendSlackNotification } from "../services/slack.service";

const router = Router();
const frontendUrl = process.env.FRONTEND_URL || "http://localhost:5173";

function redirectToIntegrations(
  res: import("express").Response,
  result: "connected" | "error",
  reason?: string
) {
  const url = new URL("/integrations", frontendUrl);
  url.searchParams.set("slack", result);
  if (reason) {
    url.searchParams.set("reason", reason);
  }
  return res.redirect(url.toString());
}

router.get("/test-notification", async (_req, res) => {
  try {
    await sendSlackNotification(
      "Hello! ReachInbox Slack notification is working successfully!"
    );

    return res.json({
      success: true,
      message: "Slack notification sent successfully",
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to send Slack notification";
    console.error("Slack notification error:", error);
    return res.status(500).json({
      success: false,
      message,
    });
  }
});

// 1. Start Slack OAuth
router.get("/auth", async (_req, res) => {
  try {
    if (
      !process.env.SLACK_CLIENT_ID ||
      !process.env.SLACK_CLIENT_SECRET ||
      !process.env.SLACK_REDIRECT_URI
    ) {
      return res.status(503).json({
        success: false,
        message: "Slack OAuth is not configured",
      });
    }

    const state = randomBytes(16).toString("hex");

    await redisConnection.set(
      `slack-oauth-state:${state}`,
      "valid",
      "EX",
      600
    );

    const params = new URLSearchParams({
      client_id: process.env.SLACK_CLIENT_ID!,
      scope: "chat:write",
      redirect_uri: process.env.SLACK_REDIRECT_URI!,
      state,
    });

    return res.redirect(
      `https://slack.com/oauth/v2/authorize?${params.toString()}`
    );
  } catch (error) {
    console.error("Slack OAuth error:", error);
    return res.status(500).json({ success: false });
  }
});

// 2. Slack OAuth Callback
router.get("/callback", async (req, res) => {
  try {
    const { code, state, error } = req.query;

    if (typeof state !== "string") {
      return res.status(400).send("Invalid Slack OAuth state");
    }

    const stateKey = `slack-oauth-state:${state}`;
    const savedState = await redisConnection.get(stateKey);

    if (!savedState) {
      return res.status(400).send("Invalid or expired Slack OAuth state");
    }

    await redisConnection.del(stateKey);

    if (error) {
      return redirectToIntegrations(res, "error", "Slack authorization was denied");
    }

    if (typeof code !== "string") {
      return res.status(400).send("Invalid Slack OAuth callback");
    }

    const response = await fetch("https://slack.com/api/oauth.v2.access", {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams({
        client_id: process.env.SLACK_CLIENT_ID!,
        client_secret: process.env.SLACK_CLIENT_SECRET!,
        code,
        redirect_uri: process.env.SLACK_REDIRECT_URI!,
      }),
    });

    const data = await response.json() as {
      ok: boolean;
      error?: string;
      access_token?: string;
      team?: { id?: string; name?: string };
      authed_user?: { id?: string };
    };

    if (!data.ok || !data.access_token) {
      return redirectToIntegrations(
        res,
        "error",
        data.error || "Slack token exchange failed"
      );
    }

    await Promise.all([
      redisConnection.set("slack:bot_token", data.access_token),
      redisConnection.set("slack:team", data.team?.name || ""),
      redisConnection.set("slack:team_id", data.team?.id || ""),
    ]);

    return redirectToIntegrations(res, "connected");
  } catch (error) {
    console.error("Slack callback error:", error);
    return redirectToIntegrations(res, "error", "Slack connection failed");
  }
});

export default router;
