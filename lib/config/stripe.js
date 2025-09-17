"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.TIER_FEATURES = exports.STRIPE_PRICES = exports.getStripeClient = void 0;
const stripe_1 = __importDefault(require("stripe"));
const params_1 = require("firebase-functions/params");
// Define the secret parameter
const stripeSecretKey = (0, params_1.defineSecret)("STRIPE_SECRET_KEY");
// Lazy initialization function - only called at runtime
function getStripeClient() {
    const secretValue = stripeSecretKey.value();
    if (!secretValue) {
        throw new Error("Stripe secret key not found in Firebase Secret Manager");
    }
    return new stripe_1.default(secretValue, {
        apiVersion: "2023-08-16",
    });
}
exports.getStripeClient = getStripeClient;
// Subscription tier pricing
exports.STRIPE_PRICES = {
    ROOKIE: {
        monthly: "price_rookie_monthly",
        yearly: "price_rookie_yearly"
    },
    PRO: {
        monthly: "price_pro_monthly",
        yearly: "price_pro_yearly"
    },
    CHAMPION: {
        monthly: "price_champion_monthly",
        yearly: "price_champion_yearly"
    }
};
// Subscription tier features
exports.TIER_FEATURES = {
    ROOKIE: {
        personas: ["rookie"],
        maxConversations: 10,
        voiceEnabled: false,
        advancedAnalytics: false
    },
    PRO: {
        personas: ["rookie", "oracle", "rebel", "mentor"],
        maxConversations: 100,
        voiceEnabled: true,
        advancedAnalytics: true
    },
    CHAMPION: {
        personas: ["rookie", "oracle", "rebel", "mentor", "analyst", "zane"],
        maxConversations: -1,
        voiceEnabled: true,
        advancedAnalytics: true
    }
};
//# sourceMappingURL=stripe.js.map