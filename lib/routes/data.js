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
exports.dataRoutes = void 0;
const functions = __importStar(require("firebase-functions/v1"));
const express_1 = __importDefault(require("express"));
const cors_1 = __importDefault(require("cors"));
const data_integration_1 = require("../services/data-integration");
const auth_1 = require("../middleware/auth");
const app = (0, express_1.default)();
exports.dataRoutes = app;
app.use((0, cors_1.default)({ origin: true }));
app.use(express_1.default.json());
/**
 * Get player data by ID
 */
app.get("/player/:playerId", auth_1.authenticateUser, async (req, res) => {
    try {
        const { playerId } = req.params;
        const playerData = await data_integration_1.DataIntegrationService.getPlayerDataWithCache(playerId);
        return res.json({
            success: true,
            data: playerData
        });
    }
    catch (error) {
        functions.logger.error("Player data error:", error);
        return res.status(500).json({ error: "Failed to get player data" });
    }
});
/**
 * Get all players list
 */
app.get("/players", auth_1.authenticateUser, async (req, res) => {
    try {
        const playersData = await data_integration_1.DataIntegrationService.getTank01PlayerData();
        return res.json({
            success: true,
            data: playersData
        });
    }
    catch (error) {
        functions.logger.error("Players list error:", error);
        return res.status(500).json({ error: "Failed to get players list" });
    }
});
/**
 * Get team data
 */
app.get("/teams", auth_1.authenticateUser, async (req, res) => {
    try {
        const teamsData = await data_integration_1.DataIntegrationService.getTank01TeamData();
        return res.json({
            success: true,
            data: teamsData
        });
    }
    catch (error) {
        functions.logger.error("Teams data error:", error);
        return res.status(500).json({ error: "Failed to get teams data" });
    }
});
/**
 * Get game data
 */
app.get("/games", auth_1.authenticateUser, async (req, res) => {
    try {
        const { date } = req.query;
        const gamesData = await data_integration_1.DataIntegrationService.getTank01GameData(date);
        return res.json({
            success: true,
            data: gamesData
        });
    }
    catch (error) {
        functions.logger.error("Games data error:", error);
        return res.status(500).json({ error: "Failed to get games data" });
    }
});
/**
 * Get player stats from MySportsFeeds
 */
app.get("/stats/players", auth_1.authenticateUser, async (req, res) => {
    try {
        const { season = "current" } = req.query;
        const statsData = await data_integration_1.DataIntegrationService.getPlayerStats(season);
        return res.json({
            success: true,
            data: statsData
        });
    }
    catch (error) {
        functions.logger.error("Player stats error:", error);
        return res.status(500).json({ error: "Failed to get player stats" });
    }
});
/**
 * Get team standings
 */
app.get("/standings", auth_1.authenticateUser, async (req, res) => {
    try {
        const { season = "current" } = req.query;
        const standingsData = await data_integration_1.DataIntegrationService.getTeamStandings(season);
        return res.json({
            success: true,
            data: standingsData
        });
    }
    catch (error) {
        functions.logger.error("Standings error:", error);
        return res.status(500).json({ error: "Failed to get standings" });
    }
});
/**
 * Get advanced metrics from NFLverse
 */
app.get("/metrics/advanced", auth_1.authenticateUser, async (req, res) => {
    try {
        const metricsData = await data_integration_1.DataIntegrationService.getAdvancedPlayerMetrics();
        return res.json({
            success: true,
            data: metricsData
        });
    }
    catch (error) {
        functions.logger.error("Advanced metrics error:", error);
        return res.status(500).json({ error: "Failed to get advanced metrics" });
    }
});
/**
 * Get EPA data
 */
app.get("/metrics/epa", auth_1.authenticateUser, async (req, res) => {
    try {
        const epaData = await data_integration_1.DataIntegrationService.getEPAData();
        return res.json({
            success: true,
            data: epaData
        });
    }
    catch (error) {
        functions.logger.error("EPA data error:", error);
        return res.status(500).json({ error: "Failed to get EPA data" });
    }
});
/**
 * Get trending players
 */
app.get("/trending", auth_1.authenticateUser, async (req, res) => {
    try {
        const trendingData = await data_integration_1.DataIntegrationService.getTrendingPlayers();
        return res.json({
            success: true,
            data: trendingData
        });
    }
    catch (error) {
        functions.logger.error("Trending players error:", error);
        return res.status(500).json({ error: "Failed to get trending players" });
    }
});
/**
 * Data sources health check
 */
app.get("/health", async (req, res) => {
    try {
        const healthData = await data_integration_1.DataIntegrationService.healthCheck();
        return res.json({
            success: true,
            timestamp: new Date().toISOString(),
            sources: healthData
        });
    }
    catch (error) {
        functions.logger.error("Data health check error:", error);
        return res.status(500).json({ error: "Health check failed" });
    }
});
//# sourceMappingURL=data.js.map