"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.expressRateLimiters = exports.createExpressRateLimiter = exports.applyRateLimit = exports.withRateLimit = exports.rateLimiters = exports.createRateLimiter = void 0;
// In-memory store for rate limiting (use Redis in production)
const rateLimitStore = new Map();
// Cleanup expired entries every 5 minutes
setInterval(() => {
    const now = Date.now();
    for (const [key, entry] of rateLimitStore.entries()) {
        if (entry.resetTime < now) {
            rateLimitStore.delete(key);
        }
    }
}, 5 * 60 * 1000);
function createRateLimiter(config) {
    return async (req, res, next) => {
        var _a;
        const now = Date.now();
        // Generate key for rate limiting
        let key;
        if (config.keyGenerator) {
            key = config.keyGenerator(req);
        }
        else {
            // Use user ID if available, otherwise IP
            const userId = (_a = req.user) === null || _a === void 0 ? void 0 : _a.uid;
            key = userId || req.ip || "unknown";
        }
        // Get or create rate limit entry
        let entry = rateLimitStore.get(key);
        if (!entry || entry.resetTime < now) {
            entry = {
                count: 0,
                resetTime: now + config.windowMs
            };
        }
        // Check if limit exceeded
        if (entry.count >= config.maxRequests) {
            const retryAfter = Math.ceil((entry.resetTime - now) / 1000);
            res.status(429).json({
                error: "Rate limit exceeded",
                message: `Too many requests. Try again in ${retryAfter} seconds.`,
                retryAfter,
                limit: config.maxRequests,
                windowMs: config.windowMs
            });
            return;
        }
        // Increment counter
        entry.count++;
        rateLimitStore.set(key, entry);
        // Add rate limit headers
        res.set({
            "X-RateLimit-Limit": config.maxRequests.toString(),
            "X-RateLimit-Remaining": (config.maxRequests - entry.count).toString(),
            "X-RateLimit-Reset": entry.resetTime.toString()
        });
        if (next) {
            next();
        }
    };
}
exports.createRateLimiter = createRateLimiter;
// Predefined rate limiters
exports.rateLimiters = {
    // General API - 100 requests per 15 minutes
    general: createRateLimiter({
        windowMs: 15 * 60 * 1000,
        maxRequests: 100
    }),
    // Authentication - 5 attempts per 5 minutes
    auth: createRateLimiter({
        windowMs: 5 * 60 * 1000,
        maxRequests: 5,
        keyGenerator: (req) => {
            // Rate limit by IP for auth to prevent brute force
            return req.ip || "unknown";
        }
    }),
    // AI operations - 10 requests per minute
    ai: createRateLimiter({
        windowMs: 60 * 1000,
        maxRequests: 10
    }),
    // Data operations - 20 requests per minute
    data: createRateLimiter({
        windowMs: 60 * 1000,
        maxRequests: 20
    }),
    // Real-time operations - 30 requests per minute
    realtime: createRateLimiter({
        windowMs: 60 * 1000,
        maxRequests: 30
    }),
    // Strict rate limiting for expensive operations - 5 requests per minute
    strict: createRateLimiter({
        windowMs: 60 * 1000,
        maxRequests: 5
    })
};
// Wrapper function to apply rate limiting to Firebase Functions
function withRateLimit(rateLimiter, handler) {
    return async (req, res) => {
        try {
            await new Promise((resolve, reject) => {
                rateLimiter(req, res, () => resolve()).catch(reject);
            });
            // If rate limit passed, execute the handler
            await handler(req, res);
        }
        catch (error) {
            console.error("Rate limiter error:", error);
            res.status(500).json({
                error: "Internal server error"
            });
        }
    };
}
exports.withRateLimit = withRateLimit;
//// Alias for backward compatibility
exports.applyRateLimit = withRateLimit;
// Create Express-compatible rate limiter
function createExpressRateLimiter(config) {
    return async (req, res, next) => {
        var _a;
        const now = Date.now();
        // Generate key for rate limiting
        let key;
        if (config.keyGenerator) {
            key = config.keyGenerator(req);
        }
        else {
            // Use user ID if available, otherwise IP
            const userId = (_a = req.user) === null || _a === void 0 ? void 0 : _a.uid;
            key = userId || req.ip || "unknown";
        }
        const entry = rateLimitStore.get(key);
        if (!entry || entry.resetTime < now) {
            // Create new entry or reset expired entry
            rateLimitStore.set(key, {
                count: 1,
                resetTime: now + config.windowMs
            });
            next();
            return;
        }
        if (entry.count >= config.maxRequests) {
            res.status(429).json({
                error: "Too many requests",
                retryAfter: Math.ceil((entry.resetTime - now) / 1000)
            });
            return;
        }
        // Increment counter
        entry.count++;
        next();
    };
}
exports.createExpressRateLimiter = createExpressRateLimiter;
// Express-compatible predefined rate limiters
exports.expressRateLimiters = {
    // General API - 100 requests per 15 minutes
    general: createExpressRateLimiter({
        windowMs: 15 * 60 * 1000,
        maxRequests: 100
    }),
    // Authentication - 5 attempts per 5 minutes
    auth: createExpressRateLimiter({
        windowMs: 5 * 60 * 1000,
        maxRequests: 5,
        keyGenerator: (req) => {
            // Rate limit by IP for auth to prevent brute force
            return req.ip || "unknown";
        }
    }),
    // AI operations - 10 requests per minute
    ai: createExpressRateLimiter({
        windowMs: 60 * 1000,
        maxRequests: 10
    }),
    // Data operations - 20 requests per minute
    data: createExpressRateLimiter({
        windowMs: 60 * 1000,
        maxRequests: 20
    }),
    // Real-time operations - 30 requests per minute
    realtime: createExpressRateLimiter({
        windowMs: 60 * 1000,
        maxRequests: 30
    }),
    // Strict rate limiting for expensive operations - 5 requests per minute
    strict: createExpressRateLimiter({
        windowMs: 60 * 1000,
        maxRequests: 5
    })
};
//# sourceMappingURL=rateLimiter.js.map