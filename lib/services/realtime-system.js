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
exports.RealtimeSystemService = void 0;
const axios_1 = __importDefault(require("axios"));
const functions = __importStar(require("firebase-functions/v1"));
const firebase_1 = require("../config/firebase");
// Pusher Configuration
const PUSHER_APP_ID = process.env.PUSHER_APP_ID;
const PUSHER_KEY = process.env.PUSHER_KEY;
const PUSHER_SECRET = process.env.PUSHER_SECRET;
const PUSHER_CLUSTER = process.env.PUSHER_CLUSTER || "us2";
// Pusher REST API Configuration
const PUSHER_BASE_URL = `https://api-${PUSHER_CLUSTER}.pusherapp.com/apps/${PUSHER_APP_ID}`;
class RealtimeSystemService {
    /**
     * Initialize Pusher configuration
     */
    static async initializePusher() {
        try {
            // Verify Pusher credentials by getting app info
            await this.makePusherRequest("GET", "");
            return {
                status: "initialized",
                appId: PUSHER_APP_ID,
                cluster: PUSHER_CLUSTER,
                channels: await this.getActiveChannels()
            };
        }
        catch (error) {
            functions.logger.error("Pusher initialization error:", error);
            throw new Error(`Pusher initialization failed: ${error}`);
        }
    }
    /**
     * Create or join a draft room
     */
    static async createDraftRoom(roomId, hostUserId, settings) {
        try {
            const draftRoom = {
                roomId,
                hostUserId,
                settings: Object.assign({ leagueSize: settings.leagueSize || 12, scoringType: settings.scoringType || "standard", draftType: settings.draftType || "snake", timePerPick: settings.timePerPick || 90 }, settings),
                status: "waiting",
                participants: [hostUserId],
                currentPick: 1,
                currentPickUser: null,
                draftOrder: [],
                picks: [],
                createdAt: new Date(),
                updatedAt: new Date()
            };
            // Save draft room to Firestore
            await firebase_1.db.collection("draft_rooms").doc(roomId).set(draftRoom);
            // Create Pusher channel for the draft room
            const channelName = `draft-room-${roomId}`;
            // Trigger room created event
            await this.triggerEvent(channelName, "room-created", {
                roomId,
                hostUserId,
                settings: draftRoom.settings
            });
            return {
                roomId,
                channelName,
                draftRoom
            };
        }
        catch (error) {
            functions.logger.error("Create draft room error:", error);
            throw new Error(`Failed to create draft room: ${error}`);
        }
    }
    /**
     * Join a draft room
     */
    static async joinDraftRoom(roomId, userId) {
        try {
            const roomRef = firebase_1.db.collection("draft_rooms").doc(roomId);
            const roomDoc = await roomRef.get();
            if (!roomDoc.exists) {
                throw new Error("Draft room not found");
            }
            const roomData = roomDoc.data();
            if (roomData === null || roomData === void 0 ? void 0 : roomData.participants.includes(userId)) {
                return { message: "Already in room", roomId };
            }
            if ((roomData === null || roomData === void 0 ? void 0 : roomData.participants.length) >= (roomData === null || roomData === void 0 ? void 0 : roomData.settings.leagueSize)) {
                throw new Error("Draft room is full");
            }
            // Add user to participants
            await roomRef.update({
                participants: [...roomData === null || roomData === void 0 ? void 0 : roomData.participants, userId],
                updatedAt: new Date()
            });
            // Trigger user joined event
            const channelName = `draft-room-${roomId}`;
            await this.triggerEvent(channelName, "user-joined", {
                userId,
                participants: [...roomData === null || roomData === void 0 ? void 0 : roomData.participants, userId]
            });
            return {
                roomId,
                channelName,
                participants: [...roomData === null || roomData === void 0 ? void 0 : roomData.participants, userId]
            };
        }
        catch (error) {
            functions.logger.error("Join draft room error:", error);
            throw new Error(`Failed to join draft room: ${error}`);
        }
    }
    /**
     * Start draft in a room
     */
    static async startDraft(roomId, hostUserId) {
        try {
            const roomRef = firebase_1.db.collection("draft_rooms").doc(roomId);
            const roomDoc = await roomRef.get();
            if (!roomDoc.exists) {
                throw new Error("Draft room not found");
            }
            const roomData = roomDoc.data();
            if ((roomData === null || roomData === void 0 ? void 0 : roomData.hostUserId) !== hostUserId) {
                throw new Error("Only host can start draft");
            }
            if ((roomData === null || roomData === void 0 ? void 0 : roomData.status) !== "waiting") {
                throw new Error("Draft already started or completed");
            }
            // Generate draft order
            const participants = [...roomData === null || roomData === void 0 ? void 0 : roomData.participants];
            const draftOrder = this.generateDraftOrder(participants, roomData === null || roomData === void 0 ? void 0 : roomData.settings.draftType);
            // Update room status
            await roomRef.update({
                status: "active",
                draftOrder,
                currentPickUser: draftOrder[0],
                startedAt: new Date(),
                updatedAt: new Date()
            });
            // Trigger draft started event
            const channelName = `draft-room-${roomId}`;
            await this.triggerEvent(channelName, "draft-started", {
                draftOrder,
                currentPickUser: draftOrder[0],
                timePerPick: roomData === null || roomData === void 0 ? void 0 : roomData.settings.timePerPick
            });
            return {
                roomId,
                draftOrder,
                currentPickUser: draftOrder[0]
            };
        }
        catch (error) {
            functions.logger.error("Start draft error:", error);
            throw new Error(`Failed to start draft: ${error}`);
        }
    }
    /**
     * Make a draft pick
     */
    static async makeDraftPick(roomId, userId, playerId, playerName) {
        try {
            const roomRef = firebase_1.db.collection("draft_rooms").doc(roomId);
            const roomDoc = await roomRef.get();
            if (!roomDoc.exists) {
                throw new Error("Draft room not found");
            }
            const roomData = roomDoc.data();
            if ((roomData === null || roomData === void 0 ? void 0 : roomData.status) !== "active") {
                throw new Error("Draft is not active");
            }
            if ((roomData === null || roomData === void 0 ? void 0 : roomData.currentPickUser) !== userId) {
                throw new Error("Not your turn to pick");
            }
            const pick = {
                pickNumber: roomData === null || roomData === void 0 ? void 0 : roomData.currentPick,
                userId,
                playerId,
                playerName,
                timestamp: new Date()
            };
            // Add pick to room
            const updatedPicks = [...((roomData === null || roomData === void 0 ? void 0 : roomData.picks) || []), pick];
            const nextPickNumber = (roomData === null || roomData === void 0 ? void 0 : roomData.currentPick) + 1;
            const nextPickUser = this.getNextPickUser(roomData === null || roomData === void 0 ? void 0 : roomData.draftOrder, nextPickNumber, roomData === null || roomData === void 0 ? void 0 : roomData.settings.draftType);
            // Update room
            await roomRef.update({
                picks: updatedPicks,
                currentPick: nextPickNumber,
                currentPickUser: nextPickUser,
                updatedAt: new Date()
            });
            // Trigger pick made event
            const channelName = `draft-room-${roomId}`;
            await this.triggerEvent(channelName, "pick-made", {
                pick,
                nextPickUser,
                nextPickNumber
            });
            // Check if draft is complete
            const totalPicks = (roomData === null || roomData === void 0 ? void 0 : roomData.settings.leagueSize) * 16; // Assuming 16 rounds
            if (nextPickNumber > totalPicks) {
                await this.completeDraft(roomId);
            }
            return {
                pick,
                nextPickUser,
                nextPickNumber
            };
        }
        catch (error) {
            functions.logger.error("Make draft pick error:", error);
            throw new Error(`Failed to make draft pick: ${error}`);
        }
    }
    /**
     * Send real-time message to draft room
     */
    static async sendDraftMessage(roomId, userId, message, messageType = "chat") {
        try {
            const messageData = {
                userId,
                message,
                messageType,
                timestamp: new Date().toISOString()
            };
            // Save message to Firestore
            await firebase_1.db.collection("draft_rooms").doc(roomId)
                .collection("messages").add(messageData);
            // Trigger real-time message event
            const channelName = `draft-room-${roomId}`;
            await this.triggerEvent(channelName, "new-message", messageData);
        }
        catch (error) {
            functions.logger.error("Send draft message error:", error);
            throw new Error(`Failed to send message: ${error}`);
        }
    }
    /**
     * Trigger Pusher event
     */
    static async triggerEvent(channel, event, data) {
        try {
            const payload = {
                name: event,
                channel,
                data: JSON.stringify(data)
            };
            await this.makePusherRequest("POST", "/events", payload);
        }
        catch (error) {
            functions.logger.error("Trigger event error:", error);
            throw new Error(`Failed to trigger event: ${error}`);
        }
    }
    /**
     * Get active channels
     */
    static async getActiveChannels() {
        try {
            const response = await this.makePusherRequest("GET", "/channels");
            return response.channels;
        }
        catch (error) {
            functions.logger.error("Get channels error:", error);
            return {};
        }
    }
    /**
     * Make authenticated Pusher REST API request
     */
    static async makePusherRequest(method, path, body) {
        try {
            const timestamp = Math.floor(Date.now() / 1000);
            const bodyString = body ? JSON.stringify(body) : "";
            // Create auth signature (simplified - in production use proper HMAC)
            // const authString = `${method}\n${path}\nauth_key=${PUSHER_KEY}&auth_timestamp=${timestamp}&auth_version=1.0&body_md5=${this.md5(bodyString)}`;
            const url = `${PUSHER_BASE_URL}${path}`;
            const config = {
                method,
                url,
                headers: {
                    "Content-Type": "application/json"
                },
                params: {
                    auth_key: PUSHER_KEY,
                    auth_timestamp: timestamp,
                    auth_version: "1.0",
                    body_md5: this.md5(bodyString),
                    auth_signature: PUSHER_SECRET // Simplified - should be HMAC signature
                }
            };
            if (body) {
                config.data = body;
            }
            const response = await (0, axios_1.default)(config);
            return response.data;
        }
        catch (error) {
            functions.logger.error("Pusher request error:", error);
            throw error;
        }
    }
    /**
     * Generate draft order
     */
    static generateDraftOrder(participants, draftType) {
        const shuffled = [...participants].sort(() => Math.random() - 0.5);
        if (draftType === "snake") {
            // For snake draft, reverse order every other round
            return shuffled;
        }
        return shuffled;
    }
    /**
     * Get next pick user
     */
    static getNextPickUser(draftOrder, pickNumber, draftType) {
        const leagueSize = draftOrder.length;
        const round = Math.ceil(pickNumber / leagueSize);
        const positionInRound = ((pickNumber - 1) % leagueSize);
        if (draftType === "snake" && round % 2 === 0) {
            // Reverse order for even rounds in snake draft
            return draftOrder[leagueSize - 1 - positionInRound] || null;
        }
        return draftOrder[positionInRound] || null;
    }
    /**
     * Complete draft
     */
    static async completeDraft(roomId) {
        try {
            await firebase_1.db.collection("draft_rooms").doc(roomId).update({
                status: "completed",
                completedAt: new Date(),
                updatedAt: new Date()
            });
            const channelName = `draft-room-${roomId}`;
            await this.triggerEvent(channelName, "draft-completed", {
                roomId,
                completedAt: new Date().toISOString()
            });
        }
        catch (error) {
            functions.logger.error("Complete draft error:", error);
        }
    }
    /**
     * Simple MD5 hash (for Pusher auth)
     */
    static md5(text) {
        // Simplified hash - in production use crypto.createHash('md5')
        return Buffer.from(text).toString("base64").substring(0, 16);
    }
    /**
     * Get real-time system health
     */
    static async getRealtimeSystemHealth() {
        try {
            const channels = await this.getActiveChannels();
            const activeDraftRooms = await firebase_1.db.collection("draft_rooms")
                .where("status", "==", "active")
                .get();
            return {
                status: "healthy",
                pusher: {
                    connected: true,
                    activeChannels: Object.keys(channels).length,
                    cluster: PUSHER_CLUSTER
                },
                draftRooms: {
                    active: activeDraftRooms.size,
                    total: (await firebase_1.db.collection("draft_rooms").get()).size
                },
                lastChecked: new Date().toISOString()
            };
        }
        catch (error) {
            return {
                status: "error",
                error: error instanceof Error ? (error === null || error === void 0 ? void 0 : error.message) || "Unknown error" : "Unknown error",
                lastChecked: new Date().toISOString()
            };
        }
    }
}
exports.RealtimeSystemService = RealtimeSystemService;
// Export db for route access
RealtimeSystemService.db = firebase_1.db;
//# sourceMappingURL=realtime-system.js.map