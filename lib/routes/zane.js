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
exports.zaneRoutes = void 0;
const functions = __importStar(require("firebase-functions/v1"));
const express_1 = __importDefault(require("express"));
const cors_1 = __importDefault(require("cors"));
const zane_reporter_1 = require("../services/zane-reporter");
const auth_1 = require("../middleware/auth");
const app = (0, express_1.default)();
exports.zaneRoutes = app;
app.use((0, cors_1.default)({ origin: true }));
app.use(express_1.default.json());
/**
 * Get daily fantasy briefing
 */
app.get("/briefing", auth_1.authenticateUser, (0, auth_1.requireSubscriptionTier)(["pro", "champion"]), async (req, res) => {
    try {
        const { date } = req.query;
        let briefing;
        if (date) {
            // Get specific date briefing
            const briefingDoc = await zane_reporter_1.ZaneReporterService.db.collection("daily_briefings")
                .doc(`briefing_${date}`)
                .get();
            if (briefingDoc.exists) {
                briefing = briefingDoc.data();
            }
            else {
                // Generate briefing for requested date
                briefing = await zane_reporter_1.ZaneReporterService.generateDailyBriefing(date);
            }
        }
        else {
            // Get today's briefing or generate if doesn't exist
            const today = new Date().toISOString().split("T")[0];
            const todayBriefingDoc = await zane_reporter_1.ZaneReporterService.db.collection("daily_briefings")
                .doc(`briefing_${today}`)
                .get();
            if (todayBriefingDoc.exists) {
                briefing = todayBriefingDoc.data();
            }
            else {
                briefing = await zane_reporter_1.ZaneReporterService.generateDailyBriefing();
            }
        }
        return res.json({
            success: true,
            briefing
        });
    }
    catch (error) {
        functions.logger.error("Get briefing error:", error);
        return res.status(500).json({ error: "Failed to get daily briefing" });
    }
});
/**
 * Get breaking news
 */
app.get("/breaking-news", auth_1.authenticateUser, async (req, res) => {
    try {
        const { limit = 10, hours = 24 } = req.query;
        const cutoff = new Date(Date.now() - parseInt(hours) * 60 * 60 * 1000);
        const newsSnapshot = await zane_reporter_1.ZaneReporterService.db.collection("breaking_news")
            .where("timestamp", ">=", cutoff)
            .orderBy("timestamp", "desc")
            .limit(parseInt(limit))
            .get();
        const news = newsSnapshot.docs.map(doc => (Object.assign({ id: doc.id }, doc.data())));
        return res.json({
            success: true,
            news,
            count: news.length
        });
    }
    catch (error) {
        functions.logger.error("Get breaking news error:", error);
        return res.status(500).json({ error: "Failed to get breaking news" });
    }
});
/**
 * Get specific news item
 */
app.get("/news/:newsId", auth_1.authenticateUser, async (req, res) => {
    try {
        const { newsId } = req.params;
        const newsDoc = await zane_reporter_1.ZaneReporterService.db.collection("breaking_news")
            .doc(newsId)
            .get();
        if (!newsDoc.exists) {
            return res.status(404).json({ error: "News item not found" });
        }
        return res.json({
            success: true,
            news: Object.assign({ id: newsDoc.id }, newsDoc.data())
        });
    }
    catch (error) {
        functions.logger.error("Get news item error:", error);
        return res.status(500).json({ error: "Failed to get news item" });
    }
});
/**
 * Submit breaking news for analysis (admin/webhook endpoint)
 */
app.post("/analyze-news", async (req, res) => {
    try {
        const { headline, content, source, apiKey } = req.body;
        // Simple API key validation (in production, use proper authentication)
        const validApiKey = process.env.ZANE_API_KEY;
        if (apiKey !== validApiKey) {
            return res.status(401).json({ error: "Invalid API key" });
        }
        if (!headline || !content) {
            return res.status(400).json({ error: "Headline and content are required" });
        }
        const newsItem = await zane_reporter_1.ZaneReporterService.analyzeBreakingNews(headline, content, source || "API");
        return res.json({
            success: true,
            newsItem: {
                id: newsItem.id,
                headline: newsItem.headline,
                category: newsItem.category,
                fantasyImpact: newsItem.fantasyImpact,
                urgency: newsItem.urgency,
                affectedPlayers: newsItem.affectedPlayers,
                zaneAnalysis: newsItem.zaneAnalysis
            }
        });
    }
    catch (error) {
        functions.logger.error("Analyze news error:", error);
        return res.status(500).json({ error: "Failed to analyze news" });
    }
});
/**
 * Generate live game update
 */
app.post("/live-update", (0, auth_1.requireSubscriptionTier)(["champion"]), async (req, res) => {
    try {
        const { gameId, playData } = req.body;
        if (!gameId || !playData) {
            return res.status(400).json({ error: "Game ID and play data are required" });
        }
        const update = await zane_reporter_1.ZaneReporterService.generateLiveGameUpdate(gameId, playData);
        return res.json({
            success: true,
            update
        });
    }
    catch (error) {
        functions.logger.error("Live update error:", error);
        return res.status(500).json({ error: "Failed to generate live update" });
    }
});
/**
 * Get news by category
 */
app.get("/news/category/:category", auth_1.authenticateUser, async (req, res) => {
    try {
        const { category } = req.params;
        const { limit = 10 } = req.query;
        const validCategories = ["injury", "trade", "suspension", "depth_chart", "performance", "breaking"];
        if (!validCategories.includes(category)) {
            return res.status(400).json({ error: "Invalid category" });
        }
        const newsSnapshot = await zane_reporter_1.ZaneReporterService.db.collection("breaking_news")
            .where("category", "==", category)
            .orderBy("timestamp", "desc")
            .limit(parseInt(limit))
            .get();
        const news = newsSnapshot.docs.map(doc => (Object.assign({ id: doc.id }, doc.data())));
        return res.json({
            success: true,
            category,
            news,
            count: news.length
        });
    }
    catch (error) {
        functions.logger.error("Get news by category error:", error);
        return res.status(500).json({ error: "Failed to get news by category" });
    }
});
/**
 * Get high-impact news (fantasy impact >= 7)
 */
app.get("/high-impact", auth_1.authenticateUser, async (req, res) => {
    try {
        const { limit = 5 } = req.query;
        const newsSnapshot = await zane_reporter_1.ZaneReporterService.db.collection("breaking_news")
            .where("fantasyImpact", ">=", 7)
            .orderBy("fantasyImpact", "desc")
            .orderBy("timestamp", "desc")
            .limit(parseInt(limit))
            .get();
        const news = newsSnapshot.docs.map(doc => (Object.assign({ id: doc.id }, doc.data())));
        return res.json({
            success: true,
            news,
            count: news.length
        });
    }
    catch (error) {
        functions.logger.error("Get high-impact news error:", error);
        return res.status(500).json({ error: "Failed to get high-impact news" });
    }
});
/**
 * Get news affecting specific player
 */
app.get("/player/:playerName/news", auth_1.authenticateUser, async (req, res) => {
    try {
        const { playerName } = req.params;
        const { limit = 10 } = req.query;
        const newsSnapshot = await zane_reporter_1.ZaneReporterService.db.collection("breaking_news")
            .where("affectedPlayers", "array-contains", playerName)
            .orderBy("timestamp", "desc")
            .limit(parseInt(limit))
            .get();
        const news = newsSnapshot.docs.map(doc => (Object.assign({ id: doc.id }, doc.data())));
        return res.json({
            success: true,
            player: playerName,
            news,
            count: news.length
        });
    }
    catch (error) {
        functions.logger.error("Get player news error:", error);
        return res.status(500).json({ error: "Failed to get player news" });
    }
});
/**
 * Get Zane's voice briefing
 */
app.get("/voice-briefing", auth_1.authenticateUser, (0, auth_1.requireSubscriptionTier)(["pro", "champion"]), async (req, res) => {
    try {
        const { date } = req.query;
        const briefingDate = date || new Date().toISOString().split("T")[0];
        const briefingDoc = await zane_reporter_1.ZaneReporterService.db.collection("daily_briefings")
            .doc(`briefing_${briefingDate}`)
            .get();
        if (!briefingDoc.exists) {
            return res.status(404).json({ error: "Briefing not found for this date" });
        }
        const briefing = briefingDoc.data();
        if (!(briefing === null || briefing === void 0 ? void 0 : briefing.voiceBriefing)) {
            return res.status(404).json({ error: "Voice briefing not available" });
        }
        return res.json({
            success: true,
            voiceBriefing: briefing.voiceBriefing,
            date: briefingDate,
            duration: "estimated 3-5 minutes"
        });
    }
    catch (error) {
        functions.logger.error("Get voice briefing error:", error);
        return res.status(500).json({ error: "Failed to get voice briefing" });
    }
});
//# sourceMappingURL=zane.js.map