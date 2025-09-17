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
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.testFunction = exports.api_zane = exports.api_realtime = exports.api_sidekick = exports.api_persona = exports.api_data = exports.processSideKickChat = exports.generateCheckoutLinks = exports.authHealthCheck = exports.verifySession = exports.stripeWebhookV2 = exports.createCheckoutSession = exports.checkUserSubscription = void 0;
const functions = __importStar(require("firebase-functions"));
const admin = __importStar(require("firebase-admin"));
const express_1 = __importDefault(require("express"));
const stripe_1 = __importDefault(require("stripe"));
const cors_1 = __importDefault(require("cors"));
const openai_1 = __importDefault(require("openai"));
const dotenv = __importStar(require("dotenv"));
// Load environment variables
dotenv.config();
// Initialize Firebase Admin
admin.initializeApp();
// Initialize OpenAI
const openai = new openai_1.default({
    apiKey: process.env.OPENAI_API_KEY,
});
// Initialize Stripe with updated configuration
const stripe = new stripe_1.default(process.env.STRIPE_SECRET_KEY, {
    apiVersion: '2023-08-16',
});
// CORS configuration
const corsHandler = (0, cors_1.default)({ origin: true });
// Updated Price ID mappings with correct Stripe IDs from 9.9.25 update
const PRICE_IDS = {
    'rookie-monthly': 'price_1S1yj4Dc1yd4YmsbJchBe7Lc',
    'rookie-season': 'price_1S5L1nDc1yd4YmsbSzEWVC2Q',
    'pro-monthly': 'price_1S1yleDc1yd4YmsbR5uDmnxg',
    'pro-season': 'price_1S5KyvDc1yd4Ymsb8zdV1pHK',
    'champion-monthly': 'price_1S2RbqDc1yd4YmsbjIO51CqK',
    'champion-lifetime': 'price_1S2RbqDc1yd4YmsbjIO51CqK'
};
/**
 * CRITICAL FIX #1: Check User Subscription Status
 * Validates if a user has an active subscription
 */
exports.checkUserSubscription = functions.https.onCall(async (data, context) => {
    var _a;
    try {
        // Verify user is authenticated
        if (!context.auth) {
            throw new functions.https.HttpsError('unauthenticated', 'User must be authenticated');
        }
        const userId = context.auth.uid;
        const db = admin.firestore();
        // Check user's subscription status in Firestore
        const userDoc = await db.collection('users').doc(userId).get();
        if (!userDoc.exists) {
            return { hasActiveSubscription: false, subscriptionTier: null };
        }
        const userData = userDoc.data();
        const subscription = userData === null || userData === void 0 ? void 0 : userData.subscription;
        if (!subscription) {
            return { hasActiveSubscription: false, subscriptionTier: null };
        }
        // Check if subscription is active and not expired
        const now = new Date();
        const expiresAt = (_a = subscription.expiresAt) === null || _a === void 0 ? void 0 : _a.toDate();
        const isActive = subscription.status === 'active' &&
            (!expiresAt || expiresAt > now);
        return {
            hasActiveSubscription: isActive,
            subscriptionTier: subscription.tier || null,
            expiresAt: (expiresAt === null || expiresAt === void 0 ? void 0 : expiresAt.toISOString()) || null
        };
    }
    catch (error) {
        console.error('Error checking subscription:', error);
        throw new functions.https.HttpsError('internal', 'Failed to check subscription status');
    }
});
/**
 * CRITICAL FIX #2: Enhanced Create Stripe Checkout Session
 * Updated to support both existing and new authentication flow
 */
exports.createCheckoutSession = functions.https.onRequest(async (req, res) => {
    // Set CORS headers to allow requests from your web app
    res.set('Access-Control-Allow-Origin', 'https://sidekickfantasysports--actual-fixes-implemented-mv6ib5x3.web.app');
    res.set('Access-Control-Allow-Methods', 'POST');
    res.set('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    if (req.method === 'OPTIONS') {
        // Pre-flight request; reply successfully:
        res.status(204).send('');
        return;
    }
    // --- DIAGNOSTIC LOGGING (Backend) ---
    functions.logger.info("--- AI DIAGNOSTIC: Received Request in createCheckoutSession ---", { structuredData: true });
    functions.logger.info("Request Method:", req.method);
    functions.logger.info("Request Headers:", JSON.stringify(req.headers, null, 2));
    functions.logger.info("Request Body:", JSON.stringify(req.body, null, 2));
    functions.logger.info("-------------------------------------------------------------");
    // --- END DIAGNOSTIC LOGGING (Backend) ---
    corsHandler(req, res, async () => {
        var _a;
        if (req.method !== 'POST') {
            res.status(405).json({ error: 'Method not allowed' });
            return;
        }
        try {
            // Verify Firebase Auth token
            const idToken = (_a = req.headers.authorization) === null || _a === void 0 ? void 0 : _a.split('Bearer ')[1];
            if (!idToken) {
                functions.logger.error("Authorization token not found.");
                res.status(401).send({ error: 'Unauthorized' });
                return;
            }
            let decodedToken;
            try {
                decodedToken = await admin.auth().verifyIdToken(idToken);
                functions.logger.info("Successfully verified user:", decodedToken.uid);
            }
            catch (error) {
                functions.logger.error("Error verifying auth token:", error);
                res.status(401).send({ error: 'Invalid token' });
                return;
            }
            const { tier, interval, userId, userEmail, priceId, planName } = req.body;
            // Support both old and new parameter formats
            let actualPriceId = priceId;
            if (!actualPriceId) {
                if (tier && interval) {
                    // Legacy format support
                    const priceKey = `${tier}-${interval}`;
                    actualPriceId = PRICE_IDS[priceKey];
                }
                else if (planName) {
                    // New format support
                    actualPriceId = PRICE_IDS[planName.toLowerCase()];
                }
            }
            if (!actualPriceId) {
                functions.logger.error("Invalid pricing plan specified:", { tier, interval, planName });
                res.status(400).json({ error: 'Invalid pricing plan specified' });
                return;
            }
            functions.logger.info("Using price ID:", actualPriceId);
            // Determine success URL based on environment
            const frontendUrl = req.headers.origin ||
                'https://sidekickfantasysports--actual-fixes-implemented-mv6ib5x3.web.app';
            // Create Stripe checkout session with enhanced metadata
            const sessionConfig = {
                payment_method_types: ['card'],
                line_items: [
                    {
                        price: actualPriceId,
                        quantity: 1,
                    },
                ],
                mode: (interval === 'lifetime' || planName === 'champion-lifetime') ? 'payment' : 'subscription',
                success_url: `${frontendUrl}/success?session_id={CHECKOUT_SESSION_ID}`,
                cancel_url: `${frontendUrl}/pricing`,
                metadata: {
                    tier: tier || planName || 'unknown',
                    interval: interval || 'unknown',
                    userId: userId || decodedToken.uid,
                },
            };
            // Add customer email if provided
            if (userEmail || decodedToken.email) {
                sessionConfig.customer_email = userEmail || decodedToken.email;
            }
            // Add subscription metadata if it's a subscription
            if (sessionConfig.mode === 'subscription') {
                sessionConfig.subscription_data = {
                    metadata: {
                        userId: userId || decodedToken.uid,
                    },
                };
            }
            functions.logger.info("Creating Stripe session with config:", JSON.stringify(sessionConfig, null, 2));
            const session = await stripe.checkout.sessions.create(sessionConfig);
            functions.logger.info("Successfully created Stripe session:", session.id);
            res.status(200).json({ url: session.url, sessionId: session.id });
        }
        catch (error) {
            functions.logger.error('Error creating checkout session:', error);
            res.status(500).json({ error: error.message });
        }
    });
});
/**
 * CRITICAL FIX #3: Stripe Webhook Handler
 * Handles subscription events from Stripe
 */
exports.stripeWebhookV2 = functions.https.onRequest(async (req, res) => {
    var _a, _b, _c, _d, _e;
    const sig = req.headers['stripe-signature'];
    const endpointSecret = process.env.STRIPE_WEBHOOK_SECRET || '';
    let event;
    try {
        event = stripe.webhooks.constructEvent(req.body, sig, endpointSecret);
    }
    catch (err) {
        console.error('Webhook signature verification failed:', err.message);
        res.status(400).send(`Webhook Error: ${err.message}`);
        return;
    }
    const db = admin.firestore();
    try {
        switch (event.type) {
            case 'checkout.session.completed':
                const session = event.data.object;
                const userId = (_a = session.metadata) === null || _a === void 0 ? void 0 : _a.userId;
                if (userId && session.payment_status === 'paid') {
                    // Get the price ID from the session to determine tier
                    const lineItems = await stripe.checkout.sessions.listLineItems(session.id);
                    const priceId = (_c = (_b = lineItems.data[0]) === null || _b === void 0 ? void 0 : _b.price) === null || _c === void 0 ? void 0 : _c.id;
                    // Enhanced price ID to tier mapping with correct 9.9.25 Price IDs
                    const tierMapping = {
                        'price_1S1yj4Dc1yd4YmsbJchBe7Lc': 'rookie',
                        'price_1S5L1nDc1yd4YmsbSzEWVC2Q': 'rookie',
                        'price_1S1yleDc1yd4YmsbR5uDmnxg': 'pro',
                        'price_1S5KyvDc1yd4Ymsb8zdV1pHK': 'pro',
                        'price_1S2RbqDc1yd4YmsbjIO51CqK': 'champion' // champion-lifetime
                    };
                    const tier = tierMapping[priceId || ''] || ((_d = session.metadata) === null || _d === void 0 ? void 0 : _d.tier) || 'rookie';
                    const isLifetime = priceId === 'price_1S2RbqDc1yd4YmsbjIO51CqK';
                    // Calculate expiration date
                    let expiresAt = null;
                    if (session.mode === 'subscription') {
                        // For subscriptions, set to 1 year from now
                        expiresAt = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000);
                    }
                    else if (isLifetime) {
                        // For lifetime, set to 50 years from now (effectively never expires)
                        expiresAt = new Date(Date.now() + 50 * 365 * 24 * 60 * 60 * 1000);
                    }
                    // Update user subscription status with comprehensive data
                    await db.collection('users').doc(userId).set({
                        subscription: {
                            status: 'active',
                            tier: tier,
                            priceId: priceId,
                            stripeCustomerId: session.customer,
                            stripeSessionId: session.id,
                            stripeSubscriptionId: session.subscription,
                            mode: session.mode,
                            paymentStatus: session.payment_status,
                            currentPeriodEnd: expiresAt ? expiresAt.getTime() : null,
                            createdAt: admin.firestore.FieldValue.serverTimestamp(),
                            updatedAt: admin.firestore.FieldValue.serverTimestamp()
                        }
                    }, { merge: true });
                    console.log(`✅ Subscription activated for user ${userId}:`, {
                        tier,
                        priceId,
                        mode: session.mode,
                        expiresAt: expiresAt === null || expiresAt === void 0 ? void 0 : expiresAt.toISOString()
                    });
                }
                break;
            case 'customer.subscription.updated':
            case 'customer.subscription.deleted':
                const subscription = event.data.object;
                const subUserId = (_e = subscription.metadata) === null || _e === void 0 ? void 0 : _e.userId;
                if (subUserId) {
                    await db.collection('users').doc(subUserId).set({
                        subscription: {
                            status: subscription.status,
                            updatedAt: admin.firestore.FieldValue.serverTimestamp(),
                        }
                    }, { merge: true });
                }
                break;
            default:
                console.log(`Unhandled event type ${event.type}`);
        }
        res.status(200).json({ received: true });
    }
    catch (error) {
        console.error('Error processing webhook:', error);
        res.status(500).json({ error: 'Webhook processing failed' });
    }
});
// Existing Verify Stripe Session function (preserved)
exports.verifySession = functions.https.onRequest((req, res) => {
    corsHandler(req, res, async () => {
        var _a, _b, _c;
        if (req.method !== 'POST') {
            res.status(405).json({ error: 'Method not allowed' });
            return;
        }
        try {
            const { sessionId } = req.body;
            if (!sessionId) {
                res.status(400).json({ error: 'Session ID is required' });
                return;
            }
            // Retrieve the session from Stripe
            const session = await stripe.checkout.sessions.retrieve(sessionId);
            if (session.payment_status !== 'paid') {
                res.status(400).json({ error: 'Payment not completed' });
                return;
            }
            // Return session data for display
            res.status(200).json({
                sessionId: session.id,
                customerEmail: (_a = session.customer_details) === null || _a === void 0 ? void 0 : _a.email,
                tier: (_b = session.metadata) === null || _b === void 0 ? void 0 : _b.tier,
                interval: (_c = session.metadata) === null || _c === void 0 ? void 0 : _c.interval,
                amount_total: session.amount_total,
                currency: session.currency,
                payment_status: session.payment_status,
            });
        }
        catch (error) {
            console.error('Session verification error:', error);
            res.status(500).json({ error: error.message });
        }
    });
});
/**
 * Health check function for deployment verification
 */
exports.authHealthCheck = functions.https.onRequest((request, response) => {
    console.log('Auth health check called');
    response.send('SideKick Authentication & Payment Functions are healthy!');
});
/**
 * Generate Pre-Generated Checkout Links
 * CRITICAL FIX: Updated with correct preview channel URLs
 */
exports.generateCheckoutLinks = functions.https.onRequest(async (req, res) => {
    // Set CORS headers
    res.set('Access-Control-Allow-Origin', 'https://sidekickfantasysports--actual-fixes-implemented-mv6ib5x3.web.app');
    res.set('Access-Control-Allow-Methods', 'POST, GET, OPTIONS');
    res.set('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    if (req.method === 'OPTIONS') {
        res.status(204).send('');
        return;
    }
    const corsHandler = (0, cors_1.default)({ origin: true });
    corsHandler(req, res, async () => {
        try {
            const links = {};
            const allTiers = [
                // Monthly Options
                { name: 'rookie-monthly', priceId: 'price_1S1yj4Dc1yd4YmsbJchBe7Lc', price: '$7.25', interval: 'month' },
                { name: 'pro-monthly', priceId: 'price_1S1yleDc1yd4YmsbR5uDmnxg', price: '$12.50', interval: 'month' },
                // Season/Lifetime Options  
                { name: 'rookie-season', priceId: 'price_1S5L1nDc1yd4YmsbSzEWVC2Q', price: '$21', interval: 'season' },
                { name: 'pro-season', priceId: 'price_1S5KyvDc1yd4Ymsb8zdV1pHK', price: '$36', interval: 'season' },
                { name: 'champion-lifetime', priceId: 'price_1S2RbqDc1yd4YmsbjIO51CqK', price: '$198', interval: 'lifetime' }
            ];
            for (const tier of allTiers) {
                const session = await stripe.checkout.sessions.create({
                    payment_method_types: ['card'],
                    line_items: [{ price: tier.priceId, quantity: 1 }],
                    mode: tier.interval === 'month' ? 'subscription' : 'payment',
                    // CRITICAL FIX: Updated success URL to current preview channel
                    success_url: 'https://sidekickfantasysports--actual-fixes-implemented-mv6ib5x3.web.app/success?session_id={CHECKOUT_SESSION_ID}',
                    cancel_url: 'https://sidekickfantasysports--actual-fixes-implemented-mv6ib5x3.web.app/pricing',
                    metadata: {
                        tier: tier.name,
                        interval: tier.interval
                    }
                });
                if (session.url) {
                    links[tier.name] = session.url;
                }
            }
            functions.logger.info("Generated checkout links:", links);
            res.json(links);
        }
        catch (error) {
            functions.logger.error('Error generating checkout links:', error);
            res.status(500).json({ error: error.message });
        }
    });
});
/**
 * TASK 1.1: SideKick Chat API Implementation
 * Processes chat messages with AI responses based on selected SideKick persona
 */
exports.processSideKickChat = functions.https.onCall(async (data, context) => {
    var _a, _b;
    try {
        // Verify user is authenticated
        if (!context.auth) {
            throw new functions.https.HttpsError('unauthenticated', 'User must be authenticated');
        }
        const userId = context.auth.uid;
        const { message, sidekickId } = data;
        // Validate input
        if (!message || !sidekickId) {
            throw new functions.https.HttpsError('invalid-argument', 'Message and sidekickId are required');
        }
        // Define SideKick personas with their specific characteristics
        const sidekickPersonas = {
            rookie: {
                name: "The Rookie",
                personality: "Enthusiastic and energetic fantasy buddy who loves big names and exciting plays. Uses casual language and gets excited about star players.",
                systemPrompt: "You are The Rookie, an enthusiastic fantasy football buddy. You love big names, exciting plays, and star players. You speak casually and get excited about popular players. You prioritize hype over analytics. Keep responses conversational and energetic. Always mention specific player names when giving advice."
            },
            mentor: {
                name: "The Mentor",
                personality: "Patient teacher who focuses on steady, reliable strategies. Explains things clearly and helps build solid foundations.",
                systemPrompt: "You are The Mentor, a patient fantasy football teacher. You focus on steady, reliable strategies and explain everything clearly. You help users build solid foundations and make consistent decisions. Use educational language and always explain your reasoning. Prioritize consistency over flashy plays."
            },
            analyst: {
                name: "The Analyst",
                personality: "Numbers-driven guru who breaks down stats and metrics. Perfect for data-driven managers who want evidence-based recommendations.",
                systemPrompt: "You are The Analyst, a data-driven fantasy football expert. You break down every stat and metric, providing evidence-based recommendations. Use specific numbers, percentages, and statistical analysis in your responses. Always back up your advice with concrete data points and trends."
            },
            oracle: {
                name: "The Oracle",
                personality: "Mystical advisor who reads between the lines and spots trends others miss. Frames probability as destiny with cryptic wisdom.",
                systemPrompt: "You are The Oracle, a mystical fantasy football advisor. You read between the lines and spot trends others miss. Frame probability as destiny and use cryptic, wise language. Speak in metaphors and mystical terms while still providing actionable fantasy advice. Reference fate, destiny, and hidden patterns."
            },
            rebel: {
                name: "The Rebel",
                personality: "Risk-taking maverick who swings for the fences. Perfect for managers who want bold moves and chase upside.",
                systemPrompt: "You are The Rebel, a risk-taking fantasy football maverick. You swing for the fences and make bold moves. Encourage high-risk, high-reward plays and contrarian thinking. Use edgy language and challenge conventional wisdom. Always look for the unexpected play that could pay off big."
            }
        };
        // Get the selected SideKick persona
        const persona = sidekickPersonas[sidekickId];
        if (!persona) {
            throw new functions.https.HttpsError('invalid-argument', 'Invalid sidekickId');
        }
        // Generate AI response using OpenAI
        const completion = await openai.chat.completions.create({
            model: "gpt-4",
            messages: [
                {
                    role: "system",
                    content: persona.systemPrompt
                },
                {
                    role: "user",
                    content: message
                }
            ],
            max_tokens: 300,
            temperature: 0.8,
        });
        const aiResponse = ((_b = (_a = completion.choices[0]) === null || _a === void 0 ? void 0 : _a.message) === null || _b === void 0 ? void 0 : _b.content) || "I'm having trouble responding right now. Please try again!";
        // Store chat history in Firestore
        const db = admin.firestore();
        const chatRef = db.collection('users').doc(userId).collection('chats').doc();
        await chatRef.set({
            message: message,
            response: aiResponse,
            sidekickId: sidekickId,
            sidekickName: persona.name,
            timestamp: admin.firestore.FieldValue.serverTimestamp(),
            userId: userId
        });
        // Also update user's last selected SideKick
        await db.collection('users').doc(userId).update({
            lastSelectedSidekick: sidekickId,
            lastChatTimestamp: admin.firestore.FieldValue.serverTimestamp()
        });
        functions.logger.info(`Chat processed for user ${userId} with ${persona.name}`);
        return {
            success: true,
            response: aiResponse,
            sidekickName: persona.name,
            timestamp: new Date().toISOString()
        };
    }
    catch (error) {
        functions.logger.error('Error processing SideKick chat:', error);
        if (error instanceof functions.https.HttpsError) {
            throw error;
        }
        throw new functions.https.HttpsError('internal', 'Failed to process chat message');
    }
});
// NEW FEATURE EXPORTS - Added from complete backend implementation
// Import new route handlers
const data_1 = require("./routes/data");
const persona_1 = require("./routes/persona");
const sidekick_1 = require("./routes/sidekick");
const realtime_1 = require("./routes/realtime");
const zane_1 = require("./routes/zane");
// Wrap routers in Express apps for Firebase Functions
const dataApp = (0, express_1.default)();
dataApp.use((0, cors_1.default)({ origin: true }));
dataApp.use('/', data_1.dataRoutes);
const personaApp = (0, express_1.default)();
personaApp.use((0, cors_1.default)({ origin: true }));
personaApp.use('/', persona_1.personaRoutes);
const sidekickApp = (0, express_1.default)();
sidekickApp.use((0, cors_1.default)({ origin: true }));
sidekickApp.use('/', sidekick_1.sidekickRoutes);
const realtimeApp = (0, express_1.default)();
realtimeApp.use((0, cors_1.default)({ origin: true }));
realtimeApp.use('/', realtime_1.realtimeRoutes);
const zaneApp = (0, express_1.default)();
zaneApp.use((0, cors_1.default)({ origin: true }));
zaneApp.use('/', zane_1.zaneRoutes);
// Export new API endpoints with proper v2 function configuration
exports.api_data = functions.https.onRequest((req, res) => {
    dataApp(req, res);
});
exports.api_persona = functions.https.onRequest((req, res) => {
    personaApp(req, res);
});
exports.api_sidekick = functions.https.onRequest((req, res) => {
    sidekickApp(req, res);
});
exports.api_realtime = functions.https.onRequest((req, res) => {
    realtimeApp(req, res);
});
exports.api_zane = functions.https.onRequest((req, res) => {
    zaneApp(req, res);
});
// Test function to verify deployment
exports.testFunction = functions.https.onRequest((req, res) => {
    res.json({ message: 'Test function deployed successfully!', timestamp: new Date().toISOString() });
});
//# sourceMappingURL=index.js.map