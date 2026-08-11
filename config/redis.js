const redis = require("redis");

const client = redis.createClient({
    url: process.env.REDIS_URL || "redis://127.0.0.1:6379"
});

client.on("connect", () => {
    console.log("Redis Connected");
});

client.on("error", (error) => {
    // Log and keep the app alive - routes fall back to MongoDB when cache is down
    console.error("Redis Error:", error.message);
});

(async () => {
    try {
        await client.connect();
    } catch (error) {
        console.error("Redis Initial Connection Failed:", error.message);
    }
})();

// Cache TTL used across routes (seconds)
const CACHE_TTL = 300;

// Safe wrappers so a Redis outage never crashes a request - they just
// fall through to MongoDB instead of throwing.
async function safeGet(key) {
    try {
        if (!client.isReady) return null;
        return await client.get(key);
    } catch (error) {
        console.error("Redis GET failed:", error.message);
        return null;
    }
}

async function safeSet(key, value, ttl = CACHE_TTL) {
    try {
        if (!client.isReady) return;
        await client.set(key, value, { EX: ttl });
    } catch (error) {
        console.error("Redis SET failed:", error.message);
    }
}

async function safeDel(key) {
    try {
        if (!client.isReady) return;
        await client.del(key);
    } catch (error) {
        console.error("Redis DEL failed:", error.message);
    }
}

module.exports = client;
module.exports.safeGet = safeGet;
module.exports.safeSet = safeSet;
module.exports.safeDel = safeDel;
module.exports.CACHE_TTL = CACHE_TTL;
