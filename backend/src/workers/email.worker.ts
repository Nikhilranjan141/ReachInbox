
import "dotenv/config";
import { Worker } from "bullmq";
import { redisConnection } from "../config/redis";
import { prisma } from "../config/database";
import { sendEmail } from "../services/email.service";
import { indexEmailJob } from "../services/elasticsearch.service";
import { checkEmailRateLimit } from "../services/rateLimiter.service";
import { emailQueue } from "../queues/email.queue";
import { sendSlackNotification } from "../services/slack.service";

const concurrency = Number(process.env.WORKER_CONCURRENCY || 5);

const emailWorker = new Worker(
  "email-queue",

  async (job) => {
    const { emailJobId, recipient, subject, body } = job.data;

    console.log("--------------------------------");
    console.log("Processing Email Job:", job.id);

   
try {


const emailRecord = await prisma.emailJob.findUnique({
  where: { id: emailJobId },
  include: { senderAccount: true },
});

if (!emailRecord) {
  throw new Error("Email job not found in database");
}

if (!emailRecord.senderAccount.isActive) {
  throw new Error("Sender account is inactive");
}

  // Minimum interval between emails from the same sender
  const minIntervalMs =
    emailRecord.senderAccount.minIntervalSeconds * 1000;

  if (minIntervalMs > 0) {
    const intervalKey = `sender:interval:${emailRecord.senderAccountId}`;

    // Atomically reserve the sender's sending interval
    const lock = await redisConnection.set(
      intervalKey,
      "1",
      "PX",
      minIntervalMs,
      "NX"
    );

    if (lock !== "OK") {
      const remainingMs = await redisConnection.pttl(intervalKey);
      const retryDelay = Math.max(remainingMs, 1000) + 1000;
      const nextRunAt = new Date(Date.now() + retryDelay);

      const newJob = await emailQueue.add(
        "send-email",
        { emailJobId, recipient, subject, body },
        { delay: retryDelay }
      );

      await prisma.emailJob.update({
        where: { id: emailJobId },
        data: {
          status: "SCHEDULED",
          scheduledAt: nextRunAt,
          queueJobId: String(newJob.id),
          logs: {
            create: {
              type: "RESCHEDULED",
              message: `Minimum sender interval reached. Retrying after ${retryDelay}ms.`,
            },
          },
        },
      });

      console.log("Minimum interval reached. Email rescheduled:", emailJobId);

      return {
        success: true,
        rescheduled: true,
        reason: "MINIMUM_INTERVAL",
        emailJobId,
      };
    }
  }

  const rateLimit = await checkEmailRateLimit(
    emailRecord.senderAccountId,
    emailRecord.senderAccount.hourlyLimit
  );

  if (!rateLimit.allowed) {
    const retryDelay = rateLimit.retryAfterMs + 1000;
    const nextRunAt = new Date(Date.now() + retryDelay);

    const hourBucket = Math.floor(Date.now() / 3600000);
    const isGlobalLimit = rateLimit.blockedBy === "GLOBAL";
    const alertKey = isGlobalLimit
      ? `slack:rate-limit-alert:global:${hourBucket}`
      : `slack:rate-limit-alert:sender:${emailRecord.senderAccountId}:${hourBucket}`;
    try {
      const shouldNotify = await redisConnection.set(
        alertKey,
        "sending",
        "EX",
        60,
        "NX"
      );

      if (shouldNotify === "OK") {
        await sendSlackNotification(
          isGlobalLimit
            ? `Global email rate limit reached (${rateLimit.globalHourlyLimit} emails per UTC hour). Pending emails will retry after the current hourly window.`
            : `Hourly email rate limit reached for sender ${emailRecord.senderAccount.email} (${rateLimit.limit} emails per UTC hour). Pending emails will retry after the current hourly window.`
        );
        await redisConnection.set(alertKey, "sent", "EX", 3600);
      }
    } catch (notificationError) {
      try {
        await redisConnection.del(alertKey);
      } catch (releaseError) {
        console.error("Could not release Slack rate-limit alert lock:", releaseError);
      }
      console.error("Slack rate-limit notification failed:", notificationError);
    }

    const newJob = await emailQueue.add(
      "send-email",
      { emailJobId, recipient, subject, body },
      { delay: retryDelay }
    );

    await prisma.emailJob.update({
      where: { id: emailJobId },
      data: {
        status: "SCHEDULED",
        scheduledAt: nextRunAt,
        queueJobId: String(newJob.id),
        logs: {
          create: {
            type: "RESCHEDULED",
            message: `${rateLimit.blockedBy === "GLOBAL" ? "Global" : "Sender"} hourly rate limit reached. Email rescheduled for the next UTC hour.`,
          },
        },
      },
    });

    console.log("Rate limit reached. Email rescheduled:", emailJobId);

    return {
      success: true,
      rescheduled: true,
      emailJobId,
    };
  }

  await prisma.emailJob.update({
    where: { id: emailJobId },
    data: {
      status: "PROCESSING",
      attempts: { increment: 1 },
      logs: {
        create: {
          type: "PROCESSING",
          message: "Email processing started",
        },
      },
    },
  });

  const updatedEmail = await prisma.emailJob.findUnique({
    where: { id: emailJobId },
  });

  if (updatedEmail) {
    await indexEmailJob(updatedEmail);
  }

  const info = await sendEmail(recipient, subject, body);

  await prisma.emailJob.update({
    where: { id: emailJobId },
    data: {
      status: "SENT",
      sentAt: new Date(),
      lastError: null,
      logs: {
        create: {
          type: "SENT",
          message: "Email sent successfully",
          metadata: {
            messageId: info.messageId,
          },
        },
      },
    },
  });

  const sentEmail = await prisma.emailJob.findUnique({
    where: { id: emailJobId },
  });

  if (sentEmail) {
    await indexEmailJob(sentEmail);
  }

  console.log("Email sent and database updated!");

  return {
    success: true,
    recipient,
    messageId: info.messageId,
  };

} catch (error) {
  const message =
    error instanceof Error ? error.message : "Unknown error";

  const isFinalAttempt =
    job.attemptsMade + 1 >= Number(job.opts.attempts || 1);

  await prisma.emailJob.update({
    where: { id: emailJobId },
    data: {
      status: isFinalAttempt ? "FAILED" : "QUEUED",
      lastError: message,
      logs: {
        create: {
          type: isFinalAttempt ? "FAILED" : "RESCHEDULED",
          message,
        },
      },
    },
  });

  const failedEmail = await prisma.emailJob.findUnique({
    where: { id: emailJobId },
  });

  if (failedEmail) {
    await indexEmailJob(failedEmail);
  }

  throw error;
}

  },

  {
    connection: redisConnection,
    concurrency,
  }
);

emailWorker.on("completed", (job) => {
  console.log(`Job ${job.id} completed successfully!`);
});

emailWorker.on("failed", (job, error) => {
  console.error(`Job ${job?.id} failed:`, error.message);
});

emailWorker.on("error", (error) => {
  console.error("Worker error:", error.message);
});

console.log(`Email Worker started with concurrency: ${concurrency}`);