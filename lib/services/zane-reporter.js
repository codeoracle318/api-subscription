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
exports.ZaneReporterService = void 0;
const functions = __importStar(require("firebase-functions/v1"));
const firebase_1 = require("../config/firebase");
const data_integration_1 = require("./data-integration");
const realtime_system_1 = require("./realtime-system");
const persona_engine_1 = require("./persona-engine");
class ZaneReporterService {
    /**
     * Generate breaking news analysis
     */
    static async analyzeBreakingNews(headline, content, source = "API") {
        try {
            // Extract affected players and teams
            const affectedPlayers = this.extractPlayersFromNews(content);
            const affectedTeams = this.extractTeamsFromNews(content);
            // Classify news category
            const category = this.classifyNewsCategory(headline, content);
            // Calculate fantasy impact score
            const fantasyImpact = await this.calculateFantasyImpact(content, affectedPlayers, category);
            // Determine urgency level
            const urgency = this.determineUrgency(category, fantasyImpact);
            // Generate Zane's analysis
            const zaneAnalysis = await persona_engine_1.PersonaEngineService.generatePersonaResponse("ZANE", `Analyze this breaking news for fantasy impact: ${headline}. ${content}`, {
                userId: "system",
                persona: "ZANE",
                conversationId: "zane_news_analysis",
                messageHistory: [],
                userPreferences: {
                    favoriteTeams: [],
                    riskTolerance: "moderate",
                    experienceLevel: "expert"
                },
                currentWeek: persona_engine_1.PersonaEngineService.getCurrentWeek(),
                season: persona_engine_1.PersonaEngineService.getCurrentSeason()
            }, { news_content: content, affected_players: affectedPlayers });
            const newsItem = {
                id: `news_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
                headline,
                content,
                category,
                fantasyImpact,
                affectedPlayers,
                affectedTeams,
                urgency,
                source,
                timestamp: new Date(),
                zaneAnalysis
            };
            // Voice functionality removed for Zane - text-only mode
            // newsItem.voiceReport is intentionally omitted
            // Save to database
            await firebase_1.db.collection("breaking_news").doc(newsItem.id).set(newsItem);
            // Broadcast urgent news via real-time
            if (urgency === "urgent") {
                await realtime_system_1.RealtimeSystemService.triggerEvent("breaking-news", "urgent-news", {
                    newsItem,
                    timestamp: new Date().toISOString()
                });
            }
            return newsItem;
        }
        catch (error) {
            functions.logger.error("Breaking news analysis error:", error);
            throw new Error(`Failed to analyze breaking news: ${error}`);
        }
    }
    /**
     * Generate daily fantasy briefing
     */
    static async generateDailyBriefing(date) {
        try {
            const briefingDate = date || new Date().toISOString().split("T")[0];
            // Get recent breaking news
            const recentNews = await this.getRecentBreakingNews(24); // Last 24 hours
            // Get top stories (highest fantasy impact)
            const topStories = recentNews
                .sort((a, b) => b.fantasyImpact - a.fantasyImpact)
                .slice(0, 5);
            // Generate Start 'Em / Sit 'Em recommendations
            const startEmSitEm = await this.generateStartSitRecommendations();
            // Generate sleeper alerts
            const sleeperAlerts = await this.generateSleeperAlerts();
            // Get weather watch
            const weatherWatch = await this.getWeatherWatch();
            // Get injury report
            const injuryReport = await this.getInjuryReport();
            // Generate Zane's daily commentary
            const zaneCommentary = await persona_engine_1.PersonaEngineService.generatePersonaResponse("ZANE", `Provide your daily fantasy football briefing for ${briefingDate}. Cover the top stories, key matchups, and what fantasy managers need to know today.`, {
                userId: "system",
                persona: "ZANE",
                conversationId: "zane_daily_briefing",
                messageHistory: [],
                userPreferences: {
                    favoriteTeams: [],
                    riskTolerance: "moderate",
                    experienceLevel: "expert"
                },
                currentWeek: persona_engine_1.PersonaEngineService.getCurrentWeek(),
                season: persona_engine_1.PersonaEngineService.getCurrentSeason()
            }, {
                top_stories: topStories,
                start_sit: startEmSitEm,
                sleepers: sleeperAlerts,
                weather: weatherWatch,
                injuries: injuryReport
            });
            const briefing = {
                id: `briefing_${briefingDate}`,
                date: briefingDate,
                topStories,
                startEmSitEm,
                sleeperAlerts,
                weatherWatch,
                injuryReport,
                zaneCommentary,
                createdAt: new Date()
            };
            // Voice functionality removed for Zane - text-only mode
            // briefing.voiceBriefing is intentionally omitted
            // Save briefing
            await firebase_1.db.collection("daily_briefings").doc(briefing.id).set(briefing);
            // Broadcast briefing availability
            await realtime_system_1.RealtimeSystemService.triggerEvent("daily-briefing", "briefing-ready", {
                briefingId: briefing.id,
                date: briefingDate,
                topStoriesCount: topStories.length
            });
            return briefing;
        }
        catch (error) {
            functions.logger.error("Daily briefing error:", error);
            throw new Error(`Failed to generate daily briefing: ${error}`);
        }
    }
    /**
     * Generate live game update
     */
    static async generateLiveGameUpdate(gameId, playData) {
        try {
            // Analyze play for fantasy relevance
            const fantasyRelevance = this.analyzePlayFantasyRelevance(playData);
            if (fantasyRelevance.score < 5) {
                return { update: "" }; // Skip low-relevance plays
            }
            // Generate Zane's live commentary
            const liveUpdate = await persona_engine_1.PersonaEngineService.generatePersonaResponse("ZANE", `Provide live fantasy football commentary for this play: ${JSON.stringify(playData)}. Focus on fantasy impact and excitement.`, {
                userId: "system",
                persona: "ZANE",
                conversationId: `zane_live_${gameId}`,
                messageHistory: [],
                userPreferences: {
                    favoriteTeams: [],
                    riskTolerance: "moderate",
                    experienceLevel: "expert"
                },
                currentWeek: persona_engine_1.PersonaEngineService.getCurrentWeek(),
                season: persona_engine_1.PersonaEngineService.getCurrentSeason()
            }, { play_data: playData, fantasy_relevance: fantasyRelevance });
            // Voice functionality removed for Zane - text-only mode
            // voiceUpdate generation is intentionally omitted
            // Broadcast live update
            await realtime_system_1.RealtimeSystemService.triggerEvent(`game-${gameId}`, "live-update", {
                update: liveUpdate,
                fantasyRelevance: fantasyRelevance.score,
                timestamp: new Date().toISOString()
            });
            return { update: liveUpdate };
        }
        catch (error) {
            functions.logger.error("Live game update error:", error);
            throw new Error(`Failed to generate live update: ${error}`);
        }
    }
    /**
     * Monitor news feeds for breaking stories
     */
    static async monitorNewsFeeds() {
        try {
            // This would integrate with news APIs or RSS feeds
            // For now, simulate with data from our sports APIs
            await data_integration_1.DataIntegrationService.getTrendingPlayers();
            // Check for significant changes that warrant news alerts
            // This is a simplified version - production would have more sophisticated monitoring
            functions.logger.info("News monitoring completed", {
                timestamp: new Date().toISOString()
            });
        }
        catch (error) {
            functions.logger.error("News monitoring error:", error);
        }
    }
    /**
     * Helper methods
     */
    static extractPlayersFromNews(content) {
        // Extract player names from news content
        const playerPattern = /\b[A-Z][a-z]+ [A-Z][a-z]+\b/g;
        const matches = content.match(playerPattern) || [];
        // Filter out common false positives
        const excludeWords = ["New York", "Los Angeles", "Green Bay", "New England"];
        return matches.filter(match => !excludeWords.includes(match));
    }
    static extractTeamsFromNews(content) {
        const teams = [
            "Chiefs", "Bills", "Cowboys", "49ers", "Eagles", "Dolphins", "Ravens", "Bengals",
            "Chargers", "Jaguars", "Jets", "Giants", "Steelers", "Lions", "Packers", "Vikings"
        ];
        return teams.filter(team => content.toLowerCase().includes(team.toLowerCase()));
    }
    static classifyNewsCategory(headline, content) {
        const text = (headline + " " + content).toLowerCase();
        if (text.includes("injur") || text.includes("hurt") || text.includes("questionable"))
            return "injury";
        if (text.includes("trade") || text.includes("acquire"))
            return "trade";
        if (text.includes("suspend") || text.includes("fine"))
            return "suspension";
        if (text.includes("depth") || text.includes("starter") || text.includes("backup"))
            return "depth_chart";
        if (text.includes("touchdown") || text.includes("yards") || text.includes("stats"))
            return "performance";
        return "breaking";
    }
    static async calculateFantasyImpact(content, affectedPlayers, category) {
        // Simplified fantasy impact calculation
        let baseScore = 5;
        // Category modifiers
        const categoryModifiers = {
            injury: 8,
            trade: 7,
            suspension: 6,
            depth_chart: 5,
            performance: 4,
            breaking: 6
        };
        baseScore = categoryModifiers[category];
        // Player count modifier
        if (affectedPlayers.length > 2)
            baseScore += 1;
        // Content analysis modifiers
        if (content.toLowerCase().includes("out for season"))
            baseScore = 10;
        if (content.toLowerCase().includes("questionable"))
            baseScore += 1;
        if (content.toLowerCase().includes("probable"))
            baseScore -= 1;
        return Math.min(10, Math.max(1, baseScore));
    }
    static determineUrgency(category, fantasyImpact) {
        if (fantasyImpact >= 9)
            return "urgent";
        if (fantasyImpact >= 7)
            return "high";
        if (fantasyImpact >= 5)
            return "medium";
        return "low";
    }
    static async getRecentBreakingNews(hours) {
        const cutoff = new Date(Date.now() - hours * 60 * 60 * 1000);
        const snapshot = await firebase_1.db.collection("breaking_news")
            .where("timestamp", ">=", cutoff)
            .orderBy("timestamp", "desc")
            .get();
        return snapshot.docs.map(doc => doc.data());
    }
    static async generateStartSitRecommendations() {
        // Simplified recommendations - would use real player analysis
        return {
            starts: [
                { player: "Josh Allen", reason: "Favorable matchup vs weak secondary", confidence: 9 },
                { player: "Christian McCaffrey", reason: "High volume expected in potential shootout", confidence: 8 }
            ],
            sits: [
                { player: "Player X", reason: "Tough matchup against top-ranked defense", confidence: 7 }
            ]
        };
    }
    static async generateSleeperAlerts() {
        return [
            { player: "Sleeper Player", reason: "Increased target share with WR1 out", upside: "WR2 potential" }
        ];
    }
    static async getWeatherWatch() {
        return [
            { game: "Bills @ Dolphins", conditions: "Heavy rain expected", impact: "Lower passing volume likely" }
        ];
    }
    static async getInjuryReport() {
        return [
            { player: "Star Player", status: "Questionable", timeline: "Game-time decision", impact: 8 }
        ];
    }
    static analyzePlayFantasyRelevance(playData) {
        let score = 1;
        const reasons = [];
        // Analyze play type, players involved, yardage, etc.
        if (playData.touchdown) {
            score += 5;
            reasons.push("Touchdown scored");
        }
        if (playData.yards > 20) {
            score += 2;
            reasons.push("Big play");
        }
        return { score: Math.min(10, score), reasons };
    }
    static compileBriefingText(briefing) {
        return `Good morning fantasy managers! This is Zane with your daily fantasy football briefing for ${briefing.date}. 

${briefing.zaneCommentary}

Here are today's top stories: ${briefing.topStories.map(story => story.headline).join(". ")}

For your lineups today: Start ${briefing.startEmSitEm.starts.map(s => s.player).join(", ")}. Consider sitting ${briefing.startEmSitEm.sits.map(s => s.player).join(", ")}.

Keep an eye on these sleeper picks: ${briefing.sleeperAlerts.map(s => s.player).join(", ")}.

That's your briefing for today. Good luck with your lineups!`;
    }
}
exports.ZaneReporterService = ZaneReporterService;
// Export db for route access
ZaneReporterService.db = firebase_1.db;
//# sourceMappingURL=zane-reporter.js.map