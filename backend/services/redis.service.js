import Redis from "ioredis";

// Check if we are using cloud redis (not localhost)
const isCloudRedis = process.env.REDIS_HOST && process.env.REDIS_HOST !== "localhost" && process.env.REDIS_HOST !== "127.0.0.1";

const redisClient = new Redis({
  host: process.env.REDIS_HOST || "localhost",
  port: Number(process.env.REDIS_PORT) || 6379,
  password: process.env.REDIS_PASSWORD || undefined,
  // ⚡ Cloud Redis (Upstash) ke liye TLS enable karna zaroori hai
  tls: isCloudRedis ? { rejectUnauthorized: false } : undefined,
  retryStrategy: (times) => {
    const delay = Math.min(times * 50, 2000);
    console.log(`🔄 Redis retry attempt ${times}, waiting ${delay}ms...`);
    return delay;
  },
  maxRetriesPerRequest: null,
});

redisClient.on("connect", () => {
  console.log("✅ Redis connected successfully!");
});

redisClient.on("error", (err) => {
  console.error("❌ Redis Error:", err.message);
});

export default redisClient;