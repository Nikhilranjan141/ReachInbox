
## Architecture and Implementation Details

### Scheduling Workflow

1. User schedules an email through the React dashboard or CSV upload.
2. Express validates the request.
3. Prisma stores the email job and its status in PostgreSQL.
4. BullMQ adds the job to Redis with the required delay.
5. At the scheduled time, the worker picks up the job.
6. The worker checks rate limits and minimum sender interval.
7. The email is sent through Ethereal SMTP.
8. The final status and processing logs are updated in PostgreSQL.

### Persistence and Restart Recovery

- PostgreSQL stores email records, statuses and logs.
- Redis stores BullMQ queue and delayed-job data.
- BullMQ can resume pending jobs after worker restarts when Redis data is retained.
- PostgreSQL and Redis must remain available, and their data must not be deleted, for pending jobs to recover.

### Rate Limiting and Concurrency

- Global hourly sending limit.
- Per-sender hourly limit.
- Minimum interval between emails from the same sender.
- Redis-based coordination for rate-limit checks.
- Jobs that exceed configured limits are rescheduled instead of being discarded.
- Worker concurrency is configurable using environment variables.
- Failed jobs use retry attempts with exponential backoff.

### Ethereal SMTP Configuration

1. Create a test account at https://ethereal.email/
2. Copy the generated SMTP username and password.
3. Configure ETHEREAL_HOST, ETHEREAL_PORT, ETHEREAL_USER and ETHEREAL_PASS in backend/.env.
4. Restart the backend and worker.
5. Check the Ethereal preview URL to view test emails.

Ethereal is a testing SMTP service. Emails are not delivered to real recipient inboxes.

### Assumptions, Shortcuts and Trade-offs

- Ethereal SMTP is used for testing instead of a production email provider.
- Google OAuth is implemented for authentication.
- Slack OAuth is used for notification integration.
- Redis data retention is required for BullMQ pending-job recovery.
- The backend and worker must both be running for scheduled emails to be processed.
- Rate limits and concurrency depend on the configured environment variables.

## Architecture and Workflow

1. User schedules an email through the React dashboard or CSV upload.
2. Express validates the request.
3. Prisma stores email details in PostgreSQL.
4. BullMQ adds the scheduled job to Redis.
5. The worker processes jobs when their scheduled time arrives.
6. Rate limits and minimum sender intervals are checked.
7. Emails are sent using Ethereal SMTP.
8. Email status and logs are updated in PostgreSQL.

## Persistence and Restart Recovery

- PostgreSQL stores email records, statuses, and logs.
- Redis stores BullMQ queue and delayed-job data.
- Pending jobs can resume after a worker restart when Redis data is retained.
- PostgreSQL and Redis must remain available.

## Rate Limiting and Concurrency

- Global and per-sender hourly rate limits.
- Minimum interval between emails from the same sender.
- Jobs exceeding rate limits are rescheduled instead of discarded.
- Worker concurrency is configurable through environment variables.
- Failed jobs use retry with exponential backoff.

## Assumptions and Trade-offs

- Ethereal SMTP is used for email testing, not production delivery.
- Google OAuth and Slack OAuth are used for integrations.
- Both the backend and worker must be running for scheduled emails to be processed.
- Rate limits and concurrency depend on the configured environment variables.
- Redis data must be retained for pending BullMQ jobs to survive restarts.
