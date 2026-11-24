# ReachInbox – Email Scheduler

A full-stack email scheduling application built with React, TypeScript, Node.js, Express, PostgreSQL, Redis, and BullMQ.

## Features

- Schedule emails for future delivery
- Background email processing using BullMQ and Redis
- Persistent job queue and retry mechanism
- Email status tracking: Scheduled, Processing, Sent, Failed
- Idempotency to prevent duplicate scheduling
- Configurable worker concurrency
- Minimum interval between emails
- Hourly rate limiting with automatic rescheduling
- Ethereal SMTP email testing
- Elasticsearch email indexing and search
- Bull Board queue monitoring dashboard
- CSV email upload
- Slack OAuth integration and notifications
- Google OAuth integration
- React dashboard with email statistics

## Tech Stack

**Frontend:** React, TypeScript, Vite, Tailwind CSS, Axios

**Backend:** Node.js, Express, TypeScript

**Database:** PostgreSQL, Prisma ORM

**Queue & Cache:** Redis, BullMQ

**Search:** Elasticsearch

**Integrations:** Slack OAuth, Google OAuth

**Email:** Nodemailer, Ethereal SMTP

## Project Structure

```text
ReachInbox/
├── backend/
│   ├── prisma/
│   ├── src/
│   │   ├── config/
│   │   ├── queues/
│   │   ├── routes/
│   │   ├── services/
│   │   ├── utils/
│   │   └── workers/
│   └── generated/
├── frontend/
│   └── src/
└── docker-compose.yml
```

## Setup

### 1. Start infrastructure

```bash
docker compose up -d
```

### 2. Backend

```bash
cd backend
npm install
npx prisma generate
npx prisma migrate dev
npx tsx src/utils/server.ts
```

Start the worker in another terminal:

```bash
cd backend
npx tsx src/workers/email.worker.ts
```

### 3. Frontend

```bash
cd frontend
npm install
npm run dev
```

## URLs

- Frontend: http://localhost:5173
- Backend: http://localhost:5000
- Bull Board: http://localhost:5000/admin/queues

## Environment Variables

Create `backend/.env` using the required database, Redis, Elasticsearch, SMTP, Slack OAuth, and Google OAuth configuration.

Never commit `.env` files or expose API keys, passwords, OAuth secrets, or tokens.

## Production Build

Frontend:

```bash
cd frontend
npm run build
```

Backend TypeScript check:

```bash
cd backend
npx tsc --noEmit
```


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
- Jobs exceeding configured limits are rescheduled instead of discarded.
- Worker concurrency is configurable through environment variables.
- Failed jobs use retry with exponential backoff.

## Assumptions and Trade-offs

- Ethereal SMTP is used for testing instead of a production email provider.
- Google OAuth and Slack OAuth are used for integrations.
- Both the backend and worker must be running for scheduled emails to be processed.
- Rate limits and concurrency depend on the configured environment variables.
- Redis data must be retained for pending BullMQ jobs to survive restarts.