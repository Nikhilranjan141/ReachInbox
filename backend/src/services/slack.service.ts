import { redisConnection } from "../config/redis";

export async function sendSlackNotification(message: string): Promise<void> {
  const botToken =
    (await redisConnection.get("slack:bot_token")) ||
    process.env.SLACK_BOT_TOKEN;
  const channelId = process.env.SLACK_CHANNEL_ID;

  if (!botToken) {
    throw new Error("Slack bot token is missing");
  }

  if (!channelId) {
    throw new Error("SLACK_CHANNEL_ID is missing");
  }

  const response = await fetch("https://slack.com/api/chat.postMessage", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${botToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      channel: channelId,
      text: message,
    }),
  });

  const result = await response.json() as {
    ok: boolean;
    error?: string;
  };

  if (!response.ok || !result.ok) {
    throw new Error(result.error || "Failed to send Slack notification");
  }
}
