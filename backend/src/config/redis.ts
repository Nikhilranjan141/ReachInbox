
import "dotenv/config";
import IORedis from "ioredis";

export const redisConnection = new IORedis(
  process.env.REDIS_HOST || "redis://127.0.0.1:6379",
  {
    maxRetriesPerRequest: null,
    enableReadyCheck: true,
  }
);

redisConnection.on("connect", () => {
  console.log("Redis connected successfully!");
});

redisConnection.on("error", (error) => {
  console.error("Redis connection error:", error.message);
});
