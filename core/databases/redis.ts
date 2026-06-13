import Redis from "ioredis";

let client: Redis | null = null;

export const getRedisClient = (redisUrl: string): Redis => {
  if (!client) {
    client = new Redis(redisUrl, { maxRetriesPerRequest: 2 });
  }
  return client;
};

export const checkRedis = async (redisUrl: string): Promise<string> => {
  try {
    const pong = await getRedisClient(redisUrl).ping();
    return pong === "PONG" ? "reachable" : "unreachable";
  } catch {
    return "unreachable";
  }
};
