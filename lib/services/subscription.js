"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.SubscriptionService = void 0;
const stripe_1 = require("../config/stripe");
const firebase_1 = require("../config/firebase");
const auth_service_1 = require("./auth-service");
class SubscriptionService {
    /**
     * Create a Stripe checkout session for subscription
     */
    static async createCheckoutSession(userId, tier, interval = "monthly") {
        try {
            const stripe = (0, stripe_1.getStripeClient)(); // Lazy initialization at runtime
            const user = await auth_service_1.AuthService.getUserByUid(userId);
            if (!user || !user.stripeCustomerId) {
                throw new Error("User or Stripe customer not found");
            }
            const priceId = stripe_1.STRIPE_PRICES[tier.toUpperCase()][interval];
            const session = await stripe.checkout.sessions.create({
                customer: user.stripeCustomerId,
                payment_method_types: ["card"],
                line_items: [
                    {
                        price: priceId,
                        quantity: 1,
                    },
                ],
                mode: "subscription",
                success_url: `${process.env.FRONTEND_URL}/dashboard?session_id={CHECKOUT_SESSION_ID}`,
                cancel_url: `${process.env.FRONTEND_URL}/pricing`,
                metadata: {
                    userId: userId,
                    tier: tier
                }
            });
            return session.url;
        }
        catch (error) {
            throw new Error(`Failed to create checkout session: ${error}`);
        }
    }
    /**
     * Handle successful subscription creation
     */
    static async handleSubscriptionCreated(subscription) {
        try {
            const customerId = subscription.customer;
            const subscriptionId = subscription.id;
            // Find user by Stripe customer ID
            const usersQuery = await firebase_1.db.collection(firebase_1.COLLECTIONS.USERS)
                .where("stripeCustomerId", "==", customerId)
                .limit(1)
                .get();
            if (usersQuery.empty) {
                throw new Error("User not found for Stripe customer");
            }
            const userDoc = usersQuery.docs[0];
            const userId = userDoc.id;
            // Determine subscription tier from price ID
            const priceId = subscription.items.data[0].price.id;
            const tier = this.getTierFromPriceId(priceId);
            // Update user subscription status
            await auth_service_1.AuthService.updateUser(userId, {
                subscriptionTier: tier,
                subscriptionStatus: "active",
                subscriptionId: subscriptionId
            });
        }
        catch (error) {
            throw new Error(`Failed to handle subscription created: ${error}`);
        }
    }
    /**
     * Handle subscription cancellation
     */
    static async handleSubscriptionCanceled(subscription) {
        try {
            const subscriptionId = subscription.id;
            // Find user by subscription ID
            const usersQuery = await firebase_1.db.collection(firebase_1.COLLECTIONS.USERS)
                .where("subscriptionId", "==", subscriptionId)
                .limit(1)
                .get();
            if (usersQuery.empty) {
                throw new Error("User not found for subscription");
            }
            const userDoc = usersQuery.docs[0];
            const userId = userDoc.id;
            // Update user to Rookie tier
            await auth_service_1.AuthService.updateUser(userId, {
                subscriptionTier: "rookie",
                subscriptionStatus: "canceled"
            });
        }
        catch (error) {
            throw new Error(`Failed to handle subscription canceled: ${error}`);
        }
    }
    /**
     * Get subscription tier from Stripe price ID
     */
    static getTierFromPriceId(priceId) {
        for (const [tier, prices] of Object.entries(stripe_1.STRIPE_PRICES)) {
            if (prices.monthly === priceId || prices.yearly === priceId) {
                return tier.toLowerCase();
            }
        }
        return "rookie"; // Default fallback
    }
    /**
     * Check if user has access to feature
     */
    static hasFeatureAccess(userTier, feature) {
        const tierFeatures = stripe_1.TIER_FEATURES[userTier.toUpperCase()];
        return tierFeatures[feature];
    }
    /**
     * Check if user can access persona
     */
    static canAccessPersona(userTier, persona) {
        const tierFeatures = stripe_1.TIER_FEATURES[userTier.toUpperCase()];
        return tierFeatures.personas.includes(persona);
    }
    /**
     * Get user's subscription status
     */
    static async getSubscriptionStatus(userId) {
        try {
            const user = await auth_service_1.AuthService.getUserByUid(userId);
            if (!user || !user.subscriptionId) {
                return { status: "inactive", tier: "rookie" };
            }
            const stripe = (0, stripe_1.getStripeClient)(); // Lazy initialization
            const subscription = await stripe.subscriptions.retrieve(user.subscriptionId);
            return {
                status: subscription.status,
                tier: user.subscriptionTier,
                currentPeriodEnd: new Date(subscription.current_period_end * 1000),
                cancelAtPeriodEnd: subscription.cancel_at_period_end
            };
        }
        catch (error) {
            throw new Error(`Failed to get subscription status: ${error}`);
        }
    }
    /**
     * Validate Stripe webhook signature
     */
    static validateWebhookSignature(payload, signature) {
        try {
            const stripe = require("stripe")(process.env.STRIPE_SECRET_KEY);
            const endpointSecret = process.env.STRIPE_WEBHOOK_SECRET;
            if (!endpointSecret) {
                throw new Error("Webhook secret not configured");
            }
            stripe.webhooks.constructEvent(payload, signature, endpointSecret);
            return true;
        }
        catch (error) {
            console.error("Webhook signature validation failed:", (error === null || error === void 0 ? void 0 : error.message) || "Unknown error");
            return false;
        }
    }
    /**
     * Process Stripe webhook event
     */
    static async processWebhookEvent(event) {
        try {
            switch (event.type) {
                case "customer.subscription.created":
                case "customer.subscription.updated":
                    await this.handleSubscriptionUpdate(event.data.object);
                    break;
                case "customer.subscription.deleted":
                    await this.handleSubscriptionCancellation(event.data.object);
                    break;
                case "invoice.payment_succeeded":
                    await this.handlePaymentSuccess(event.data.object);
                    break;
                case "invoice.payment_failed":
                    await this.handlePaymentFailure(event.data.object);
                    break;
                default:
                    console.log(`Unhandled event type: ${event.type}`);
            }
        }
        catch (error) {
            console.error("Webhook event processing failed:", (error === null || error === void 0 ? void 0 : error.message) || "Unknown error");
            throw error;
        }
    }
    static async handleSubscriptionUpdate(subscription) {
        // Implementation for subscription updates
        console.log("Handling subscription update:", subscription.id);
    }
    static async handleSubscriptionCancellation(subscription) {
        // Implementation for subscription cancellation
        console.log("Handling subscription cancellation:", subscription.id);
    }
    static async handlePaymentSuccess(invoice) {
        // Implementation for payment success
        console.log("Handling payment success:", invoice.id);
    }
    static async handlePaymentFailure(invoice) {
        // Implementation for payment failure
        console.log("Handling payment failure:", invoice.id);
    }
}
exports.SubscriptionService = SubscriptionService;
//# sourceMappingURL=subscription.js.map