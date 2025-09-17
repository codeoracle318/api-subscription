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
exports.personaRoutes = void 0;
const functions = __importStar(require("firebase-functions/v1"));
const express_1 = __importDefault(require("express"));
const cors_1 = __importDefault(require("cors"));
const persona_engine_1 = require("../services/persona-engine");
const auth_1 = require("../middleware/auth");
const app = (0, express_1.default)();
exports.personaRoutes = app;
app.use((0, cors_1.default)({ origin: true }));
app.use(express_1.default.json());
/**
 * Chat with a specific AI persona
 */
app.post("/chat/:persona", auth_1.authenticateUser, auth_1.requireActiveSubscription, async (req, res) => {
    try {
        const { persona } = req.params;
        const { message, conversationId, userPreferences } = req.body;
        if (!message) {
            return res.status(400).json({ error: "Message is required" });
        }
        // Validate persona
        const validPersonas = ["ORACLE", "REBEL", "MENTOR", "ANALYST", "ROOKIE", "ZANE"];
        if (!validPersonas.includes(persona.toUpperCase())) {
            return res.status(400).json({ error: "Invalid persona" });
        }
        const response = await persona_engine_1.PersonaEngineService.processPersonaQuery(req.user.uid, persona.toUpperCase(), message, {
            conversationId,
            userPreferences
        });
        return res.json({
            success: true,
            response: {
                text: response.textResponse,
                audio: response.audioResponse,
                conversationId: response.conversationId,
                persona: persona.toUpperCase(),
                timestamp: new Date().toISOString()
            },
            dataUsed: response.dataUsed
        });
    }
    catch (error) {
        functions.logger.error("Persona chat error:", error);
        return res.status(500).json({ error: "Failed to process chat message" });
    }
});
/**
 * Get conversation history
 */
app.get("/conversation/:conversationId", auth_1.authenticateUser, async (req, res) => {
    try {
        const { conversationId } = req.params;
        // Verify user owns this conversation
        if (!conversationId.startsWith(req.user.uid)) {
            return res.status(403).json({ error: "Access denied" });
        }
        const conversationDoc = await persona_engine_1.PersonaEngineService.db.collection("conversations")
            .doc(conversationId)
            .get();
        if (!conversationDoc.exists) {
            return res.status(404).json({ error: "Conversation not found" });
        }
        const conversation = conversationDoc.data();
        return res.json({
            success: true,
            conversation: {
                id: conversationId,
                persona: conversation === null || conversation === void 0 ? void 0 : conversation.persona,
                messageHistory: (conversation === null || conversation === void 0 ? void 0 : conversation.messageHistory) || [],
                createdAt: conversation === null || conversation === void 0 ? void 0 : conversation.createdAt,
                updatedAt: conversation === null || conversation === void 0 ? void 0 : conversation.updatedAt
            }
        });
    }
    catch (error) {
        functions.logger.error("Get conversation error:", error);
        return res.status(500).json({ error: "Failed to get conversation" });
    }
});
/**
 * Get user's conversations
 */
app.get("/conversations", auth_1.authenticateUser, async (req, res) => {
    try {
        const { limit = 20, persona } = req.query;
        let query = persona_engine_1.PersonaEngineService.db.collection("conversations")
            .where("userId", "==", req.user.uid)
            .orderBy("updatedAt", "desc")
            .limit(parseInt(limit));
        if (persona) {
            query = query.where("persona", "==", persona.toUpperCase());
        }
        const snapshot = await query.get();
        const conversations = snapshot.docs.map(doc => {
            var _a, _b, _c;
            return ({
                id: doc.id,
                persona: doc.data().persona,
                lastMessage: ((_b = (_a = doc.data().messageHistory) === null || _a === void 0 ? void 0 : _a.slice(-1)[0]) === null || _b === void 0 ? void 0 : _b.content) || "",
                messageCount: ((_c = doc.data().messageHistory) === null || _c === void 0 ? void 0 : _c.length) || 0,
                updatedAt: doc.data().updatedAt,
                createdAt: doc.data().createdAt
            });
        });
        return res.json({
            success: true,
            conversations
        });
    }
    catch (error) {
        functions.logger.error("Get conversations error:", error);
        return res.status(500).json({ error: "Failed to get conversations" });
    }
});
/**
 * Get available personas for user's subscription tier
 */
app.get("/personas", auth_1.authenticateUser, async (req, res) => {
    try {
        const userDoc = await persona_engine_1.PersonaEngineService.db.collection("users")
            .doc(req.user.uid)
            .get();
        const userData = userDoc.data();
        const subscriptionTier = (userData === null || userData === void 0 ? void 0 : userData.subscriptionTier) || "rookie";
        // Define persona access by tier
        const personaAccess = {
            rookie: ["ROOKIE"],
            pro: ["ROOKIE", "ORACLE", "REBEL", "MENTOR"],
            champion: ["ROOKIE", "ORACLE", "REBEL", "MENTOR", "ANALYST", "ZANE"]
        };
        const availablePersonas = personaAccess[subscriptionTier] || ["ROOKIE"];
        const personas = availablePersonas.map(persona => ({
            id: persona,
            name: persona_engine_1.PersonaEngineService.PERSONA_CONFIGS[persona].name,
            personality: persona_engine_1.PersonaEngineService.PERSONA_CONFIGS[persona].personality,
            available: true
        }));
        // Add locked personas for upgrade prompts
        const allPersonas = ["ROOKIE", "ORACLE", "REBEL", "MENTOR", "ANALYST", "ZANE"];
        const lockedPersonas = allPersonas.filter(p => !availablePersonas.includes(p));
        lockedPersonas.forEach(persona => {
            personas.push({
                id: persona,
                name: persona_engine_1.PersonaEngineService.PERSONA_CONFIGS[persona].name,
                personality: persona_engine_1.PersonaEngineService.PERSONA_CONFIGS[persona].personality,
                available: false
            });
        });
        return res.json({
            success: true,
            subscriptionTier,
            personas
        });
    }
    catch (error) {
        functions.logger.error("Get personas error:", error);
        return res.status(500).json({ error: "Failed to get personas" });
    }
});
/**
 * Delete conversation
 */
app.delete("/conversation/:conversationId", auth_1.authenticateUser, async (req, res) => {
    try {
        const { conversationId } = req.params;
        // Verify user owns this conversation
        if (!conversationId.startsWith(req.user.uid)) {
            return res.status(403).json({ error: "Access denied" });
        }
        await persona_engine_1.PersonaEngineService.db.collection("conversations")
            .doc(conversationId)
            .delete();
        return res.json({
            success: true,
            message: "Conversation deleted"
        });
    }
    catch (error) {
        functions.logger.error("Delete conversation error:", error);
        return res.status(500).json({ error: "Failed to delete conversation" });
    }
});
/**
 * Get persona statistics
 */
app.get("/stats", auth_1.authenticateUser, async (req, res) => {
    try {
        const conversationsSnapshot = await persona_engine_1.PersonaEngineService.db.collection("conversations")
            .where("userId", "==", req.user.uid)
            .get();
        const stats = {
            totalConversations: conversationsSnapshot.size,
            personaUsage: {},
            totalMessages: 0,
            favoritePersona: "ROOKIE"
        };
        conversationsSnapshot.docs.forEach(doc => {
            var _a;
            const data = doc.data();
            const persona = data.persona;
            const messageCount = ((_a = data.messageHistory) === null || _a === void 0 ? void 0 : _a.length) || 0;
            stats.personaUsage[persona] = (stats.personaUsage[persona] || 0) + 1;
            stats.totalMessages += messageCount;
        });
        // Find favorite persona
        let maxUsage = 0;
        Object.entries(stats.personaUsage).forEach(([persona, usage]) => {
            if (usage > maxUsage) {
                maxUsage = usage;
                stats.favoritePersona = persona;
            }
        });
        return res.json({
            success: true,
            stats
        });
    }
    catch (error) {
        functions.logger.error("Get stats error:", error);
        return res.status(500).json({ error: "Failed to get statistics" });
    }
});
//# sourceMappingURL=persona.js.map