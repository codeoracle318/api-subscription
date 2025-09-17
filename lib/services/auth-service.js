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
exports.AuthService = void 0;
const jwt = __importStar(require("jsonwebtoken"));
const firebase_1 = require("../config/firebase");
const stripe_1 = require("../config/stripe");
class AuthService {
    /**
     * Create a new user in Firestore
     */
    static async createUser(userData) {
        try {
            // Create Stripe customer
            const stripe = (0, stripe_1.getStripeClient)(); // Lazy initialization
            const stripeCustomer = await stripe.customers.create({
                email: userData.email,
                name: userData.displayName,
                metadata: {
                    subscriptionTier: userData.subscriptionTier
                }
            });
            const now = new Date();
            const user = {
                uid: "",
                email: userData.email,
                displayName: userData.displayName,
                subscriptionTier: userData.subscriptionTier,
                stripeCustomerId: stripeCustomer.id,
                subscriptionStatus: "inactive",
                createdAt: now,
                updatedAt: now,
                preferences: {
                    favoriteTeams: userData.favoriteTeams || [],
                    notifications: true,
                    voiceEnabled: userData.subscriptionTier !== "rookie",
                    selectedPersona: userData.subscriptionTier === "rookie" ? "rookie" : undefined
                },
                usage: {
                    conversationsThisMonth: 0,
                    lastResetDate: now
                }
            };
            return user;
        }
        catch (error) {
            throw new Error(`Failed to create user: ${error}`);
        }
    }
    /**
     * Get user by UID
     */
    static async getUserByUid(uid) {
        try {
            const userDoc = await firebase_1.db.collection(firebase_1.COLLECTIONS.USERS).doc(uid).get();
            if (!userDoc.exists) {
                return null;
            }
            return Object.assign({ uid }, userDoc.data());
        }
        catch (error) {
            throw new Error(`Failed to get user: ${error}`);
        }
    }
    /**
     * Update user data
     */
    static async updateUser(uid, updateData) {
        try {
            const updatePayload = Object.assign(Object.assign({}, updateData), { updatedAt: new Date() });
            await firebase_1.db.collection(firebase_1.COLLECTIONS.USERS).doc(uid).update(updatePayload);
            const updatedUser = await this.getUserByUid(uid);
            if (!updatedUser) {
                throw new Error("User not found after update");
            }
            return updatedUser;
        }
        catch (error) {
            throw new Error(`Failed to update user: ${error}`);
        }
    }
    /**
     * Verify Firebase ID token
     */
    static async verifyIdToken(idToken) {
        try {
            return await firebase_1.auth.verifyIdToken(idToken);
        }
        catch (error) {
            throw new Error(`Invalid ID token: ${error}`);
        }
    }
    /**
     * Generate custom JWT token for API access
     */
    static generateApiToken(user) {
        const payload = {
            uid: user.uid,
            email: user.email,
            subscriptionTier: user.subscriptionTier,
            subscriptionStatus: user.subscriptionStatus
        };
        // Use Firebase project ID as secret (in production, use a proper secret)
        const secret = process.env.JWT_SECRET || "sidekicksportsapp-02823395";
        return jwt.sign(payload, secret, {
            expiresIn: "24h",
            issuer: "sidekick-fantasy-sports"
        });
    }
    /**
     * Verify API token
     */
    static verifyApiToken(token) {
        try {
            const secret = process.env.JWT_SECRET || "sidekicksportsapp-02823395";
            return jwt.verify(token, secret);
        }
        catch (error) {
            throw new Error(`Invalid API token: ${error}`);
        }
    }
    /**
     * Update user's last login timestamp
     */
    static async updateLastLogin(uid) {
        try {
            await firebase_1.db.collection(firebase_1.COLLECTIONS.USERS).doc(uid).update({
                lastLoginAt: new Date(),
                updatedAt: new Date()
            });
        }
        catch (error) {
            throw new Error(`Failed to update last login: ${error}`);
        }
    }
}
exports.AuthService = AuthService;
// Export auth for route access
AuthService.auth = firebase_1.auth;
//# sourceMappingURL=auth-service.js.map