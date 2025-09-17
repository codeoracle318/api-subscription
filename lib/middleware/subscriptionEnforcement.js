"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || function (mod) {
    if (mod && mod.__esModule) return mod;
    var result = {};
    if (mod != null) for (var k in mod) if (k !== "default" && Object.prototype.hasOwnProperty.call(mod, k)) __createBinding(result, mod, k);
    __setModuleDefault(result, mod);
    return result;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.hasPersonaAccess = exports.hasFeatureAccess = exports.requireSubscription = exports.enforceSubscriptionTier = void 0;
const admin = __importStar(require("firebase-admin"));
const db = admin.firestore();
// Subscription tier hierarchy (higher number = higher tier)
const TIER_HIERARCHY = {
    "rookie": 1,
    "pro": 2,
    "champion": 3
};
// Feature access mapping
const FEATURE_ACCESS = {
    // Persona access
    "persona:rookie": ["rookie", "pro", "champion"],
    "persona:mentor": ["rookie", "pro", "champion"],
    "persona:analyst": ["pro", "champion"],
    "persona:oracle": ["pro", "champion"],
    "persona:rebel": ["pro", "champion"],
    "persona:zane": ["champion"],
    // Feature access
    "draft-room": ["pro", "champion"],
    "advanced-analytics": ["champion"],
    "voice-interaction": ["pro", "champion"],
    "real-time-updates": ["pro", "champion"],
    "priority-support": ["champion"],
    "unlimited-queries": ["champion"]
};
// Endpoint access requirements
const ENDPOINT_REQUIREMENTS = {
    // Persona chat endpoints
    "/personas/oracle/chat": { tiers: ["pro", "champion"], personaId: "oracle" },
    "/personas/rebel/chat": { tiers: ["pro", "champion"], personaId: "rebel" },
    "/personas/analyst/chat": { tiers: ["pro", "champion"], personaId: "analyst" },
    "/personas/zane/chat": { tiers: ["champion"], personaId: "zane" },
    // Draft room endpoints
    "/draft-room": { tiers: ["pro", "champion"], feature: "draft-room" },
    "/draft-room/create": { tiers: ["pro", "champion"], feature: "draft-room" },
    "/draft-room/join": { tiers: ["pro", "champion"], feature: "draft-room" },
    // Advanced analytics
    "/data/advanced": { tiers: ["champion"], feature: "advanced-analytics" },
    "/analytics/advanced": { tiers: ["champion"], feature: "advanced-analytics" },
    // Voice endpoints
    "/voice/generate": { tiers: ["pro", "champion"], feature: "voice-interaction" },
    "/voice/clone": { tiers: ["champion"], feature: "voice-interaction" },
    // Real-time endpoints
    "/realtime/subscribe": { tiers: ["pro", "champion"], feature: "real-time-updates" },
    "/realtime/publish": { tiers: ["pro", "champion"], feature: "real-time-updates" }
};
async function enforceSubscriptionTier(req, res, next) {
    var _a;
    try {
        // Extract user ID from request
        const userId = (_a = req.user) === null || _a === void 0 ? void 0 : _a.uid;
        if (!userId) {
            res.status(401).json({
                error: "Authentication required",
                code: "AUTH_REQUIRED"
            });
            return;
        }
        // Get endpoint requirement
        const requirement = getEndpointRequirement(req.path, req.method);
        if (!requirement) {
            // No subscription requirement for this endpoint
            if (next)
                next();
            return;
        }
        // Get user subscription status
        const userSubscription = await getUserSubscription(userId);
        if (!userSubscription) {
            res.status(403).json({
                error: "Subscription information not found",
                code: "SUBSCRIPTION_NOT_FOUND"
            });
            return;
        }
        // Check if user has required tier
        const hasAccess = checkTierAccess(userSubscription.tier, requirement.tiers);
        if (!hasAccess) {
            const requiredTier = getMinimumRequiredTier(requirement.tiers);
            res.status(403).json({
                error: "Subscription upgrade required",
                code: "UPGRADE_REQUIRED",
                currentTier: userSubscription.tier,
                requiredTier,
                feature: requirement.feature || requirement.personaId,
                upgradeUrl: "/pricing"
            });
            return;
        }
        // Check if subscription is active
        if (!userSubscription.isActive) {
            res.status(403).json({
                error: "Subscription is not active",
                code: "SUBSCRIPTION_INACTIVE",
                tier: userSubscription.tier,
                renewUrl: "/billing"
            });
            return;
        }
        // Add subscription info to request for downstream use
        req.user = Object.assign(Object.assign({}, req.user), { subscription: userSubscription });
        if (next)
            next();
    }
    catch (error) {
        console.error("Subscription enforcement error:", error);
        res.status(500).json({
            error: "Internal server error",
            code: "INTERNAL_ERROR"
        });
    }
}
exports.enforceSubscriptionTier = enforceSubscriptionTier;
// Get endpoint requirement based on path and method
function getEndpointRequirement(path, method) {
    // Direct path match
    if (ENDPOINT_REQUIREMENTS[path]) {
        return ENDPOINT_REQUIREMENTS[path];
    }
    // Pattern matching for dynamic routes
    for (const [pattern, requirement] of Object.entries(ENDPOINT_REQUIREMENTS)) {
        if (matchesPattern(path, pattern)) {
            return requirement;
        }
    }
    return null;
}
// Simple pattern matching for routes
function matchesPattern(path, pattern) {
    // Convert pattern to regex (simple implementation)
    const regexPattern = pattern
        .replace(/:\w+/g, "[^/]+") // Replace :param with [^/]+
        .replace(/\*/g, ".*"); // Replace * with .*
    const regex = new RegExp(`^${regexPattern}$`);
    return regex.test(path);
}
// Get user subscription from Firestore
async function getUserSubscription(userId) {
    try {
        const userDoc = await db.collection("users").doc(userId).get();
        if (!userDoc.exists) {
            return null;
        }
        const userData = userDoc.data();
        return {
            tier: (userData === null || userData === void 0 ? void 0 : userData.subscriptionTier) || "rookie",
            isActive: (userData === null || userData === void 0 ? void 0 : userData.subscriptionActive) !== false,
            expiresAt: userData === null || userData === void 0 ? void 0 : userData.subscriptionExpiresAt,
            stripeCustomerId: userData === null || userData === void 0 ? void 0 : userData.stripeCustomerId,
            features: getFeaturesByTier((userData === null || userData === void 0 ? void 0 : userData.subscriptionTier) || "rookie")
        };
    }
    catch (error) {
        console.error("Error getting user subscription:", error);
        return null;
    }
}
// Check if user tier has access to required tiers
function checkTierAccess(userTier, requiredTiers) {
    const userTierLevel = TIER_HIERARCHY[userTier] || 0;
    const minRequiredLevel = Math.min(...requiredTiers.map(tier => TIER_HIERARCHY[tier] || 0));
    return userTierLevel >= minRequiredLevel;
}
// Get minimum required tier from list
function getMinimumRequiredTier(requiredTiers) {
    return requiredTiers.reduce((min, tier) => {
        const minLevel = TIER_HIERARCHY[min] || 0;
        const tierLevel = TIER_HIERARCHY[tier] || 0;
        return tierLevel < minLevel ? tier : min;
    });
}
// Get features available for a tier
function getFeaturesByTier(tier) {
    const features = [];
    for (const [feature, allowedTiers] of Object.entries(FEATURE_ACCESS)) {
        if (allowedTiers.includes(tier)) {
            features.push(feature);
        }
    }
    return features;
}
// Middleware factory for specific requirements
function requireSubscription(requirement) {
    return async (req, res, next) => {
        var _a;
        const userId = (_a = req.user) === null || _a === void 0 ? void 0 : _a.uid;
        if (!userId) {
            res.status(401).json({
                error: "Authentication required",
                code: "AUTH_REQUIRED"
            });
            return;
        }
        const userSubscription = await getUserSubscription(userId);
        if (!userSubscription) {
            res.status(403).json({
                error: "Subscription information not found",
                code: "SUBSCRIPTION_NOT_FOUND"
            });
            return;
        }
        const hasAccess = checkTierAccess(userSubscription.tier, requirement.tiers);
        if (!hasAccess || !userSubscription.isActive) {
            const requiredTier = getMinimumRequiredTier(requirement.tiers);
            res.status(403).json({
                error: "Subscription upgrade required",
                code: "UPGRADE_REQUIRED",
                currentTier: userSubscription.tier,
                requiredTier,
                feature: requirement.feature || requirement.personaId
            });
            return;
        }
        if (next)
            next();
    };
}
exports.requireSubscription = requireSubscription;
// Helper function to check feature access
async function hasFeatureAccess(userId, feature) {
    try {
        const userSubscription = await getUserSubscription(userId);
        if (!userSubscription || !userSubscription.isActive) {
            return false;
        }
        const allowedTiers = FEATURE_ACCESS[feature];
        if (!allowedTiers) {
            return true; // Feature not restricted
        }
        return allowedTiers.includes(userSubscription.tier);
    }
    catch (error) {
        console.error("Error checking feature access:", error);
        return false;
    }
}
exports.hasFeatureAccess = hasFeatureAccess;
// Helper function to check persona access
async function hasPersonaAccess(userId, personaId) {
    return hasFeatureAccess(userId, `persona:${personaId}`);
}
exports.hasPersonaAccess = hasPersonaAccess;
//# sourceMappingURL=subscriptionEnforcement.js.map