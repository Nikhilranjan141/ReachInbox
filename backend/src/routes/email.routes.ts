
import { Router } from "express";
import { randomUUID } from "crypto";
import { prisma } from "../config/database";
import { emailQueue } from "../queues/email.queue";
import multer from "multer";
import csv from "csv-parser";
import { Readable } from "stream";
import { indexEmailJob } from "../services/elasticsearch.service";
import { elasticClient } from "../config/elasticsearch";

const router = Router();


router.get("/search", async (req, res) => {
  try {
    const searchText = String(req.query.q || "").trim();

    if (!searchText) {
      return res.status(400).json({
        success: false,
        message: "Please provide a search keyword using ?q=",
      });
    }
    
    try {
      const result = await elasticClient.search({
        index: "email_jobs",
        size: 100,
        query: {
          multi_match: {
            query: searchText,
            fields: ["recipientEmail", "subject", "body"],
            fuzziness: "AUTO",
          },
        },
      });

      const emails = result.hits.hits.map((hit) => ({
        id: hit._id,
        ...(hit._source as Record<string, any>),
      }));
      const total =
        typeof result.hits.total === "number"
          ? result.hits.total
          : result.hits.total?.value || 0;

      if (total > 0) {
        return res.status(200).json({
          success: true,
          total,
          emails,
          source: "elasticsearch",
        });
      }
    } catch (searchError) {
      console.warn("Elasticsearch search unavailable, using database:", searchError);
    }

    const emails = await prisma.emailJob.findMany({
      where: {
        OR: [
          { recipientEmail: { contains: searchText, mode: "insensitive" } },
          { subject: { contains: searchText, mode: "insensitive" } },
          { body: { contains: searchText, mode: "insensitive" } },
        ],
      },
      take: 100,
      orderBy: { createdAt: "desc" },
    });

    return res.status(200).json({
      success: true,
      total: emails.length,
      emails,
      source: "database",
    });
  } catch (error) {
    console.error("Elasticsearch search error:", error);

    return res.status(500).json({
      success: false,
      message: "Email search failed",
    });
  }
});


const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 5 * 1024 * 1024,
  },
});

router.get("/test", (_req, res) => {
  res.json({
    success: true,
    message: "Email routes are working!",
  });
});


router.get("/", async (_req, res) => {
  try {
    const emails = await prisma.emailJob.findMany({
      orderBy: {
        createdAt: "desc",
      },
      include: {
        senderAccount: {
          select: {
            email: true,
            displayName: true,
          },
        },
        logs: {
          orderBy: {
            createdAt: "desc",
          },
        },
      },
    });

    res.status(200).json({
      success: true,
      total: emails.length,
      emails,
    });
  } catch (error) {
    console.error("Fetch emails error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to fetch emails",
    });
  }
});



router.get("/status/:status", async (req, res) => {
  try {
    const { status } = req.params;

    const allowedStatuses = [
      "SCHEDULED",
      "QUEUED",
      "PROCESSING",
      "SENT",
      "FAILED",
      "CANCELLED",
    ];

    const normalizedStatus = status.toUpperCase();

    if (!allowedStatuses.includes(normalizedStatus)) {
      return res.status(400).json({
        success: false,
        message: "Invalid email status",
      });
    }

    const liveQueueStates: Record<
      string,
      | ("delayed" | "waiting" | "waiting-children" | "prioritized" | "active" | "failed")[]
    > = {
      SCHEDULED: ["delayed"],
      QUEUED: ["waiting", "waiting-children", "prioritized"],
      PROCESSING: ["active"],
      FAILED: ["failed"],
    };
    const queueJobs = liveQueueStates[normalizedStatus]
      ? await emailQueue.getJobs(liveQueueStates[normalizedStatus], 0, 999)
      : [];
    const queueEmailJobIds = queueJobs
      .map((job) => job.data.emailJobId)
      .filter((id): id is string => typeof id === "string");

    const databaseStatus = normalizedStatus as
      | "SCHEDULED"
      | "QUEUED"
      | "PROCESSING"
      | "SENT"
      | "FAILED"
      | "CANCELLED";
    const where =
      normalizedStatus === "SCHEDULED"
        ? {
            status: databaseStatus,
            OR: [
              { scheduledAt: { gt: new Date() } },
              ...(queueEmailJobIds.length
                ? [{ id: { in: queueEmailJobIds } }]
                : []),
            ],
          }
        : {
            OR: [
              { status: databaseStatus },
              ...(queueEmailJobIds.length
                ? [{ id: { in: queueEmailJobIds } }]
                : []),
            ],
          };

    const emails = await prisma.emailJob.findMany({
      where,
      orderBy: {
        createdAt: "desc",
      },
    });
    const liveQueueJobIds = new Set(queueEmailJobIds);
    const statusEmails = emails.map((email) => ({
      ...email,
      status: liveQueueJobIds.has(email.id) ? normalizedStatus : email.status,
    }));

    res.json({
      success: true,
      total: statusEmails.length,
      emails: statusEmails,
    });
  } catch (error) {
    console.error("Filter emails error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to filter emails",
    });
  }
});


router.post("/upload-csv", upload.any(), async (req, res) => {
  try {
    const uploadedFile = (req.files as Express.Multer.File[] | undefined)?.find(
      (file) => file.fieldname === "file"
    ) || (req.files as Express.Multer.File[] | undefined)?.[0];

    if (!uploadedFile) {
      return res.status(400).json({
        success: false,
        message: "Please upload a CSV file",
      });
    }

    const rows: any[] = [];

    await new Promise<void>((resolve, reject) => {
      Readable.from(uploadedFile.buffer)
        .pipe(csv())
        .on("data", (row) => rows.push(row))
        .on("end", resolve)
        .on("error", reject);
    });

    if (rows.length === 0) {
      return res.status(400).json({
        success: false,
        message: "CSV file is empty",
      });
    }

    const user = await prisma.user.upsert({
      where: { email: "test@reachinbox.local" },
      update: {},
      create: {
        googleId: "local-test-google-id",
        name: "Test User",
        email: "test@reachinbox.local",
      },
    });

    const sender = await prisma.senderAccount.upsert({
      where: {
        userId_email: {
          userId: user.id,
          email: "sender@ethereal.email",
        },
      },
      update: {},
      create: {
        email: "sender@ethereal.email",
        displayName: "ReachInbox Test Sender",
        userId: user.id,
      },
    });

    let scheduledCount = 0;
    let skippedCount = 0;

    for (const row of rows) {
      const recipient = row.recipient?.trim();
      const subject = row.subject?.trim();
      const body = row.body?.trim();
      const scheduledAt = row.scheduledAt?.trim();

      const scheduleDate = new Date(scheduledAt);

      if (
        !recipient ||
        !subject ||
        !body ||
        !scheduledAt ||
        Number.isNaN(scheduleDate.getTime()) ||
        scheduleDate.getTime() <= Date.now()
      ) {
        skippedCount++;
        continue;
      }

      const emailJob = await prisma.emailJob.create({
        data: {
          idempotencyKey: randomUUID(),
          recipientEmail: recipient,
          subject,
          body,
          scheduledAt: scheduleDate,
          status: "SCHEDULED",
          userId: user.id,
          senderAccountId: sender.id,
          logs: {
            create: {
              type: "CREATED",
              message: "Email created through CSV upload",
            },
          },
        },
      });

      await indexEmailJob(emailJob);

      const delay = scheduleDate.getTime() - Date.now();

      const job = await emailQueue.add(
        "send-email",
        {
          emailJobId: emailJob.id,
          recipient,
          subject,
          body,
        },
        {
          jobId: emailJob.id,
          delay,
        }
      );

      await prisma.emailJob.update({
        where: { id: emailJob.id },
        data: {
          queueJobId: String(job.id),
          logs: {
            create: {
              type: "QUEUED",
              message: "Email added through CSV upload",
            },
          },
        },
      });

      scheduledCount++;
    }

    res.status(201).json({
      success: true,
      message: "CSV processed successfully",
      totalRows: rows.length,
      scheduledCount,
      skippedCount,
    });
  } catch (error) {
    console.error("CSV upload error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to process CSV file",
    });
  }
});


router.post("/schedule", async (req, res) => {
  let idempotencyKey: string | undefined;

  try {
    const payload = req.body;

    if (
      typeof payload !== "object" ||
      payload === null ||
      Array.isArray(payload)
    ) {
      return res.status(400).json({
        success: false,
        message: "Request body must be a JSON object",
      });
    }

    const { recipient, subject, body, scheduledAt } = payload;

    if (
      typeof recipient !== "string" ||
      typeof subject !== "string" ||
      typeof body !== "string" ||
      typeof scheduledAt !== "string" ||
      !scheduledAt.trim()
    ) {
      return res.status(400).json({
        success: false,
        message: "All fields are required",
      });
    }

    const scheduleDate = new Date(scheduledAt);

    if (Number.isNaN(scheduleDate.getTime())) {
      return res.status(400).json({
        success: false,
        message: "Invalid scheduled date",
      });
    }

    if (scheduleDate.getTime() <= Date.now()) {
      return res.status(400).json({
        success: false,
        message: "Scheduled time must be in the future",
      });
    }

    idempotencyKey = req.get("Idempotency-Key")?.trim() || randomUUID();

    const existingJob = await prisma.emailJob.findUnique({
      where: { idempotencyKey },
    });

    if (existingJob) {
      return res.status(200).json({
        success: true,
        message: "Email already scheduled. Duplicate request ignored.",
        emailJobId: existingJob.id,
        scheduledAt: existingJob.scheduledAt,
        duplicate: true,
      });
    }

    const user = await prisma.user.upsert({
      where: { email: "test@reachinbox.local" },
      update: {},
      create: {
        googleId: "local-test-google-id",
        name: "Test User",
        email: "test@reachinbox.local",
      },
    });

    const sender = await prisma.senderAccount.upsert({
      where: {
        userId_email: {
          userId: user.id,
          email: "sender@ethereal.email",
        },
      },
      update: {},
      create: {
        email: "sender@ethereal.email",
        displayName: "ReachInbox Test Sender",
        userId: user.id,
      },
    });

    const emailJob = await prisma.emailJob.create({
      data: {
        idempotencyKey,
        recipientEmail: recipient,
        subject,
        body,
        scheduledAt: scheduleDate,
        status: "SCHEDULED",
        userId: user.id,
        senderAccountId: sender.id,
        logs: {
          create: {
            type: "CREATED",
            message: "Scheduled email created",
          },
        },
      },
    });

    await indexEmailJob(emailJob);

    const delay = scheduleDate.getTime() - Date.now();

    const job = await emailQueue.add(
      "send-email",
      {
        emailJobId: emailJob.id,
        recipient,
        subject,
        body,
      },
      {
        jobId: emailJob.id,
        delay,
      }
    );

    await prisma.emailJob.update({
      where: { id: emailJob.id },
      data: {
        queueJobId: String(job.id),
        logs: {
          create: {
            type: "QUEUED",
            message: `Email scheduled with ${delay}ms delay`,
          },
        },
      },
    });

    res.status(201).json({
      success: true,
      message: "Email scheduled successfully",
      emailJobId: emailJob.id,
      scheduledAt: scheduleDate,
      delay,
    });
  } catch (error) {
    console.error("Scheduling error:", error);

    if (
      idempotencyKey &&
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === "P2002"
    ) {
      const existingJob = await prisma.emailJob.findUnique({
        where: { idempotencyKey },
      });

      if (existingJob) {
        return res.status(200).json({
          success: true,
          message: "Email already scheduled. Duplicate request ignored.",
          emailJobId: existingJob.id,
          scheduledAt: existingJob.scheduledAt,
          duplicate: true,
        });
      }
    }

    res.status(500).json({
      success: false,
      message: "Failed to schedule email",
    });
  }
});


router.post("/:id/cancel", async (req, res) => {
  try {
    const { id } = req.params;

    const emailJob = await prisma.emailJob.findUnique({
      where: { id },
    });

    if (!emailJob) {
      return res.status(404).json({
        success: false,
        message: "Email job not found",
      });
    }

    if (
      emailJob.status === "SENT" ||
      emailJob.status === "FAILED" ||
      emailJob.status === "CANCELLED"
    ) {
      return res.status(400).json({
        success: false,
        message: `Email cannot be cancelled. Current status: ${emailJob.status}`,
      });
    }

    const job = await emailQueue.getJob(id);

    if (job) {
      const state = await job.getState();

      if (state === "active") {
        return res.status(409).json({
          success: false,
          message: "Email is already being processed",
        });
      }

      await job.remove();
    }

    await prisma.emailJob.update({
      where: { id },
      data: {
        status: "CANCELLED",
        logs: {
          create: {
            type: "CANCELLED",
            message: "Email cancelled by user",
          },
        },
      },
    });

    res.json({
      success: true,
      message: "Email cancelled successfully",
      emailJobId: id,
    });
  } catch (error) {
    console.error("Cancel email error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to cancel email",
    });
  }
});


router.get("/stats", async (req, res) => {
  try {
    const [total, scheduled, sent, failed, processing] =
      await Promise.all([
        prisma.emailJob.count(),
        prisma.emailJob.count({ where: { status: "SCHEDULED" } }),
        prisma.emailJob.count({ where: { status: "SENT" } }),
        prisma.emailJob.count({ where: { status: "FAILED" } }),
        prisma.emailJob.count({ where: { status: "PROCESSING" } }),
      ]);

    res.json({
      success: true,
      stats: {
        total,
        scheduled,
        sent,
        failed,
        processing,
      },
    });
  } catch (error) {
    console.error("Stats error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to fetch dashboard statistics",
    });
  }
});



export default router;