
import { redisConnection } from "../config/redis";

const RATE_LIMIT_SCRIPT = `
  local senderCount = tonumber(redis.call("GET", KEYS[1]) or "0")
  local globalCount = tonumber(redis.call("GET", KEYS[2]) or "0")

  local senderLimit = tonumber(ARGV[1])
  local globalLimit = tonumber(ARGV[2])
  local ttl = tonumber(ARGV[3])

  if senderCount >= senderLimit then
    return 1
  end

  if globalCount >= globalLimit then
    return 2
  end

  local newSenderCount = redis.call("INCR", KEYS[1])
  local newGlobalCount = redis.call("INCR", KEYS[2])

  if newSenderCount == 1 then
    redis.call("EXPIRE", KEYS[1], ttl)
  end

  if newGlobalCount == 1 then
    redis.call("EXPIRE", KEYS[2], ttl)
  end

  return 0
`;

export const checkEmailRateLimit = async (
  senderAccountId: string,
  senderHourlyLimit: number
) => {
  const now = Date.now();

  // Current hour bucket
  const hourBucket = Math.floor(now / 3600000);

  const senderKey = `rate-limit:sender:${senderAccountId}:${hourBucket}`;
  const globalKey = `rate-limit:global:${hourBucket}`;

  const globalHourlyLimit = Number(
    process.env.GLOBAL_HOURLY_LIMIT || 1000
  );

  // Seconds remaining until the next hour + 60 seconds
  const ttl = Math.ceil(
    (3600000 - (now % 3600000)) / 1000
  ) + 60;

  const result = await redisConnection.eval(
    RATE_LIMIT_SCRIPT,
    2,
    senderKey,
    globalKey,
    senderHourlyLimit,
    globalHourlyLimit,
    ttl
  );
  const limitCode = Number(result);

  return {
    allowed: limitCode === 0,
    blockedBy:
      limitCode === 1 ? "SENDER" : limitCode === 2 ? "GLOBAL" : null,
    limit:
      limitCode === 1
        ? senderHourlyLimit
        : limitCode === 2
          ? globalHourlyLimit
          : null,
    globalHourlyLimit,
    retryAfterMs: 3600000 - (now % 3600000),
  };
};
