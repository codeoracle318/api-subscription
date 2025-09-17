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
exports.DataIntegrationService = void 0;
const axios_1 = __importDefault(require("axios"));
const functions = __importStar(require("firebase-functions/v1"));
const firebase_1 = require("../config/firebase");
// API Configuration
const TANK01_API_KEY = process.env.TANK01_API_KEY;
const MYSPORTSFEEDS_API_KEY = process.env.MYSPORTSFEEDS_API_KEY;
class DataIntegrationService {
    /**
     * Tank01 API Integration - $25/month ULTRA plan
     */
    static async getTank01PlayerData(playerId) {
        try {
            const baseUrl = "https://tank01-nfl-live-in-game-real-time-statistics-nfl.p.rapidapi.com";
            const endpoint = playerId ? `/getNFLPlayerInfo?playerID=${playerId}` : "/getNFLPlayerList";
            const response = await axios_1.default.get(`${baseUrl}${endpoint}`, {
                headers: {
                    "X-RapidAPI-Key": TANK01_API_KEY,
                    "X-RapidAPI-Host": "tank01-nfl-live-in-game-real-time-statistics-nfl.p.rapidapi.com"
                }
            });
            return response.data;
        }
        catch (error) {
            functions.logger.error("Tank01 API error:", error);
            throw new Error(`Tank01 API request failed: ${error}`);
        }
    }
    /**
     * Get NFL team data from Tank01
     */
    static async getTank01TeamData() {
        try {
            const baseUrl = "https://tank01-nfl-live-in-game-real-time-statistics-nfl.p.rapidapi.com";
            const response = await axios_1.default.get(`${baseUrl}/getNFLTeams`, {
                headers: {
                    "X-RapidAPI-Key": TANK01_API_KEY,
                    "X-RapidAPI-Host": "tank01-nfl-live-in-game-real-time-statistics-nfl.p.rapidapi.com"
                }
            });
            return response.data;
        }
        catch (error) {
            functions.logger.error("Tank01 teams API error:", error);
            throw new Error(`Tank01 teams API request failed: ${error}`);
        }
    }
    /**
     * Get live game data from Tank01
     */
    static async getTank01GameData(gameId) {
        try {
            const baseUrl = "https://tank01-nfl-live-in-game-real-time-statistics-nfl.p.rapidapi.com";
            const endpoint = gameId ? `/getNFLGamesForDate?gameDate=${gameId}` : "/getNFLGamesForDate";
            const response = await axios_1.default.get(`${baseUrl}${endpoint}`, {
                headers: {
                    "X-RapidAPI-Key": TANK01_API_KEY,
                    "X-RapidAPI-Host": "tank01-nfl-live-in-game-real-time-statistics-nfl.p.rapidapi.com"
                }
            });
            return response.data;
        }
        catch (error) {
            functions.logger.error("Tank01 games API error:", error);
            throw new Error(`Tank01 games API request failed: ${error}`);
        }
    }
    /**
     * MySportsFeeds API Integration - $39/month plan
     */
    static async getMySportsFeedsData(endpoint) {
        try {
            const baseUrl = "https://api.mysportsfeeds.com/v2.1/pull/nfl";
            const response = await axios_1.default.get(`${baseUrl}${endpoint}`, {
                headers: {
                    "Authorization": `Basic ${Buffer.from(`${MYSPORTSFEEDS_API_KEY}:MYSPORTSFEEDS`).toString("base64")}`
                }
            });
            return response.data;
        }
        catch (error) {
            functions.logger.error("MySportsFeeds API error:", error);
            throw new Error(`MySportsFeeds API request failed: ${error}`);
        }
    }
    /**
     * Get player stats from MySportsFeeds
     */
    static async getPlayerStats(season = "current") {
        return this.getMySportsFeedsData(`/${season}/player_stats_totals.json`);
    }
    /**
     * Get team standings from MySportsFeeds
     */
    static async getTeamStandings(season = "current") {
        return this.getMySportsFeedsData(`/${season}/standings.json`);
    }
    /**
     * NFLverse API Integration - Free tier
     */
    static async getNFLverseData(endpoint) {
        try {
            const baseUrl = "https://api.nflverse.com/v1/nfl";
            const response = await axios_1.default.get(`${baseUrl}${endpoint}`);
            return response.data;
        }
        catch (error) {
            functions.logger.error("NFLverse API error:", error);
            throw new Error(`NFLverse API request failed: ${error}`);
        }
    }
    /**
     * Get advanced player metrics from NFLverse
     */
    static async getAdvancedPlayerMetrics() {
        return this.getNFLverseData("/player_stats");
    }
    /**
     * Get EPA (Expected Points Added) data
     */
    static async getEPAData() {
        return this.getNFLverseData("/pbp");
    }
    /**
     * Unified player data aggregation
     */
    static async getUnifiedPlayerData(playerId) {
        try {
            const [tank01Data, nflverseData] = await Promise.allSettled([
                this.getTank01PlayerData(playerId),
                this.getAdvancedPlayerMetrics()
            ]);
            const unifiedData = {
                playerId,
                timestamp: new Date().toISOString(),
                sources: {
                    tank01: tank01Data.status === "fulfilled" ? tank01Data.value : null,
                    nflverse: nflverseData.status === "fulfilled" ? nflverseData.value : null
                },
                processed: {
                    // Will be enhanced with persona-specific data processing
                    basicStats: {},
                    advancedMetrics: {},
                    fantasyRelevance: {}
                }
            };
            // Cache the unified data
            await this.cachePlayerData(playerId, unifiedData);
            return unifiedData;
        }
        catch (error) {
            functions.logger.error("Unified player data error:", error);
            throw new Error(`Failed to get unified player data: ${error}`);
        }
    }
    /**
     * Cache player data in Firestore
     */
    static async cachePlayerData(playerId, data) {
        try {
            await firebase_1.db.collection(firebase_1.COLLECTIONS.PLAYER_DATA).doc(playerId).set(Object.assign(Object.assign({}, data), { cachedAt: new Date(), expiresAt: new Date(Date.now() + 3600000) // 1 hour cache
             }));
        }
        catch (error) {
            functions.logger.error("Cache player data error:", error);
        }
    }
    /**
     * Get cached player data
     */
    static async getCachedPlayerData(playerId) {
        try {
            const doc = await firebase_1.db.collection(firebase_1.COLLECTIONS.PLAYER_DATA).doc(playerId).get();
            if (!doc.exists) {
                return null;
            }
            const data = doc.data();
            const now = new Date();
            // Check if cache is expired
            if ((data === null || data === void 0 ? void 0 : data.expiresAt) && data.expiresAt.toDate() < now) {
                return null;
            }
            return data;
        }
        catch (error) {
            functions.logger.error("Get cached player data error:", error);
            return null;
        }
    }
    /**
     * Get player data with caching
     */
    static async getPlayerDataWithCache(playerId) {
        // Try cache first
        const cachedData = await this.getCachedPlayerData(playerId);
        if (cachedData) {
            return cachedData;
        }
        // Fetch fresh data if not cached
        return this.getUnifiedPlayerData(playerId);
    }
    /**
     * Get trending players data
     */
    static async getTrendingPlayers() {
        try {
            // Combine data from multiple sources for trending analysis
            const [tank01Players, nflverseStats] = await Promise.allSettled([
                this.getTank01PlayerData(),
                this.getAdvancedPlayerMetrics()
            ]);
            return {
                trending: {
                    risers: [],
                    fallers: [],
                    breakouts: []
                },
                sources: {
                    tank01: tank01Players.status === "fulfilled" ? tank01Players.value : null,
                    nflverse: nflverseStats.status === "fulfilled" ? nflverseStats.value : null
                },
                lastUpdated: new Date().toISOString()
            };
        }
        catch (error) {
            functions.logger.error("Trending players error:", error);
            throw new Error(`Failed to get trending players: ${error}`);
        }
    }
    /**
     * Health check for all data sources
     */
    static async healthCheck() {
        const results = {
            tank01: { status: "unknown", latency: 0 },
            mysportsfeeds: { status: "unknown", latency: 0 },
            nflverse: { status: "unknown", latency: 0 }
        };
        // Test Tank01
        try {
            const start = Date.now();
            await this.getTank01TeamData();
            results.tank01 = { status: "healthy", latency: Date.now() - start };
        }
        catch (error) {
            results.tank01 = { status: "error", latency: 0 };
        }
        // Test MySportsFeeds
        try {
            const start = Date.now();
            await this.getTeamStandings();
            results.mysportsfeeds = { status: "healthy", latency: Date.now() - start };
        }
        catch (error) {
            results.mysportsfeeds = { status: "error", latency: 0 };
        }
        // Test NFLverse
        try {
            const start = Date.now();
            await this.getAdvancedPlayerMetrics();
            results.nflverse = { status: "healthy", latency: Date.now() - start };
        }
        catch (error) {
            results.nflverse = { status: "error", latency: 0 };
        }
        return results;
    }
}
exports.DataIntegrationService = DataIntegrationService;
//# sourceMappingURL=data-integration.js.map