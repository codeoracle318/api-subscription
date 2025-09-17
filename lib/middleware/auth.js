"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.requireActiveSubscription = exports.requireSubscriptionTier = exports.authenticateUser = void 0;
const auth_service_1 = require("../services/auth-service");
// Remove AuthenticatedRequest interface - using Express.Request with global augmentation
/**
 * Middleware to verify Firebase ID token or API token
 */
const authenticateUser = async (req, res, next) => {
    try {
        const authHeader = req.headers.authorization;
        if (!authHeader || !authHeader.startsWith("Bearer ")) {
            res.status(401).json({ error: "No authorization token provided" });
            return;
        }
        const token = authHeader.substring(7); // Remove "Bearer " prefix
        try {
            // Try to verify as Firebase ID token first
            const decodedToken = await auth_service_1.AuthService.verifyIdToken(token);
            // Get user data from Firestore
            const user = await auth_service_1.AuthService.getUserByUid(decodedToken.uid);
            if (!user) {
                res.status(401).json({ error: "User not found" });
                return;
            }
            req.user = {
                uid: user.uid,
                email: user.email,
                subscription: {
                    tier: user.subscriptionTier,
                    active: user.subscriptionStatus === "active"
                }
            };
            next();
        }
        catch (firebaseError) {
            // If Firebase token verification fails, try API token
            try {
                const decoded = auth_service_1.AuthService.verifyApiToken(token);
                req.user = decoded;
                next();
            }
            catch (apiError) {
                res.status(401).json({ error: "Invalid token" });
                return;
            }
        }
    }
    catch (error) {
        res.status(500).json({ error: "Authentication error" });
        return;
    }
};
exports.authenticateUser = authenticateUser;
/**
 * Middleware to check subscription tier access
 */
const requireSubscriptionTier = (requiredTiers) => {
    return (req, res, next) => {
        var _a;
        if (!req.user) {
            res.status(401).json({ error: "Authentication required" });
            return;
        }
        const userTier = ((_a = req.user.subscription) === null || _a === void 0 ? void 0 : _a.tier) || 'rookie';
        if (!requiredTiers.includes(userTier)) {
            res.status(403).json({
                error: "Insufficient subscription tier",
                required: requiredTiers,
                current: userTier
            });
            return;
        }
        next();
    };
};
exports.requireSubscriptionTier = requireSubscriptionTier;
/**
 * Middleware to check if subscription is active
 */
const requireActiveSubscription = (req, res, next) => {
    var _a, _b;
    if (!req.user) {
        res.status(401).json({ error: "Authentication required" });
        return;
    }
    const isActive = ((_a = req.user.subscription) === null || _a === void 0 ? void 0 : _a.active) || false;
    if (!isActive) {
        res.status(403).json({
            error: "Active subscription required",
            status: ((_b = req.user.subscription) === null || _b === void 0 ? void 0 : _b.active) ? "active" : "inactive"
        });
        return;
    }
    next();
};
exports.requireActiveSubscription = requireActiveSubscription;
//# sourceMappingURL=auth.js.map