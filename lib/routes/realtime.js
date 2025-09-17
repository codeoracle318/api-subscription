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
exports.realtimeRoutes = void 0;
const functions = __importStar(require("firebase-functions/v1"));
const express_1 = __importDefault(require("express"));
const cors_1 = __importDefault(require("cors"));
const realtime_system_1 = require("../services/realtime-system");
const auth_1 = require("../middleware/auth");
const app = (0, express_1.default)();
exports.realtimeRoutes = app;
app.use((0, cors_1.default)({ origin: true }));
app.use(express_1.default.json());
/**
 * Create a new draft room
 */
app.post("/draft-room", auth_1.authenticateUser, auth_1.requireActiveSubscription, async (req, res) => {
    try {
        const { roomId, settings } = req.body;
        if (!roomId) {
            return res.status(400).json({ error: "Room ID is required" });
        }
        const draftRoom = await realtime_system_1.RealtimeSystemService.createDraftRoom(roomId, req.user.uid, settings || {});
        return res.json({
            success: true,
            draftRoom
        });
    }
    catch (error) {
        functions.logger.error("Create draft room error:", error);
        return res.status(500).json({ error: "Failed to create draft room" });
    }
});
/**
 * Join a draft room
 */
app.post("/draft-room/:roomId/join", auth_1.authenticateUser, auth_1.requireActiveSubscription, async (req, res) => {
    try {
        const { roomId } = req.params;
        const result = await realtime_system_1.RealtimeSystemService.joinDraftRoom(roomId, req.user.uid);
        return res.json({
            success: true,
            result
        });
    }
    catch (error) {
        functions.logger.error("Join draft room error:", error);
        return res.status(500).json({ error: "Failed to join draft room" });
    }
});
/**
 * Start draft in a room
 */
app.post("/draft-room/:roomId/start", auth_1.authenticateUser, auth_1.requireActiveSubscription, async (req, res) => {
    try {
        const { roomId } = req.params;
        const result = await realtime_system_1.RealtimeSystemService.startDraft(roomId, req.user.uid);
        return res.json({
            success: true,
            result
        });
    }
    catch (error) {
        functions.logger.error("Start draft error:", error);
        return res.status(500).json({ error: "Failed to start draft" });
    }
});
/**
 * Make a draft pick
 */
app.post("/draft-room/:roomId/pick", auth_1.authenticateUser, auth_1.requireActiveSubscription, async (req, res) => {
    try {
        const { roomId } = req.params;
        const { playerId, playerName } = req.body;
        if (!playerId || !playerName) {
            return res.status(400).json({ error: "Player ID and name are required" });
        }
        const result = await realtime_system_1.RealtimeSystemService.makeDraftPick(roomId, req.user.uid, playerId, playerName);
        return res.json({
            success: true,
            result
        });
    }
    catch (error) {
        functions.logger.error("Make draft pick error:", error);
        return res.status(500).json({ error: "Failed to make draft pick" });
    }
});
/**
 * Send message to draft room
 */
app.post("/draft-room/:roomId/message", auth_1.authenticateUser, auth_1.requireActiveSubscription, async (req, res) => {
    try {
        const { roomId } = req.params;
        const { message, messageType = "chat" } = req.body;
        if (!message) {
            return res.status(400).json({ error: "Message is required" });
        }
        await realtime_system_1.RealtimeSystemService.sendDraftMessage(roomId, req.user.uid, message, messageType);
        return res.json({
            success: true,
            message: "Message sent"
        });
    }
    catch (error) {
        functions.logger.error("Send draft message error:", error);
        return res.status(500).json({ error: "Failed to send message" });
    }
});
/**
 * Get draft room details
 */
app.get("/draft-room/:roomId", auth_1.authenticateUser, async (req, res) => {
    try {
        const { roomId } = req.params;
        const roomDoc = await realtime_system_1.RealtimeSystemService.db.collection("draft_rooms")
            .doc(roomId)
            .get();
        if (!roomDoc.exists) {
            return res.status(404).json({ error: "Draft room not found" });
        }
        const roomData = roomDoc.data();
        // Check if user is participant
        if (!(roomData === null || roomData === void 0 ? void 0 : roomData.participants.includes(req.user.uid))) {
            return res.status(403).json({ error: "Access denied" });
        }
        return res.json({
            success: true,
            draftRoom: Object.assign({ roomId }, roomData)
        });
    }
    catch (error) {
        functions.logger.error("Get draft room error:", error);
        return res.status(500).json({ error: "Failed to get draft room" });
    }
});
/**
 * Get draft room messages
 */
app.get("/draft-room/:roomId/messages", auth_1.authenticateUser, async (req, res) => {
    try {
        const { roomId } = req.params;
        const { limit = 50 } = req.query;
        // Verify user is in the room
        const roomDoc = await realtime_system_1.RealtimeSystemService.db.collection("draft_rooms")
            .doc(roomId)
            .get();
        if (!roomDoc.exists) {
            return res.status(404).json({ error: "Draft room not found" });
        }
        const roomData = roomDoc.data();
        if (!(roomData === null || roomData === void 0 ? void 0 : roomData.participants.includes(req.user.uid))) {
            return res.status(403).json({ error: "Access denied" });
        }
        // Get messages
        const messagesSnapshot = await realtime_system_1.RealtimeSystemService.db.collection("draft_rooms")
            .doc(roomId)
            .collection("messages")
            .orderBy("timestamp", "desc")
            .limit(parseInt(limit))
            .get();
        const messages = messagesSnapshot.docs.map(doc => (Object.assign({ id: doc.id }, doc.data()))).reverse(); // Reverse to get chronological order
        return res.json({
            success: true,
            messages
        });
    }
    catch (error) {
        functions.logger.error("Get draft messages error:", error);
        return res.status(500).json({ error: "Failed to get messages" });
    }
});
/**
 * Get user's draft rooms
 */
app.get("/draft-rooms", auth_1.authenticateUser, async (req, res) => {
    try {
        const { status, limit = 10 } = req.query;
        let query = realtime_system_1.RealtimeSystemService.db.collection("draft_rooms")
            .where("participants", "array-contains", req.user.uid)
            .orderBy("updatedAt", "desc")
            .limit(parseInt(limit));
        if (status) {
            query = query.where("status", "==", status);
        }
        const snapshot = await query.get();
        const draftRooms = snapshot.docs.map(doc => (Object.assign({ roomId: doc.id }, doc.data())));
        return res.json({
            success: true,
            draftRooms
        });
    }
    catch (error) {
        functions.logger.error("Get draft rooms error:", error);
        return res.status(500).json({ error: "Failed to get draft rooms" });
    }
});
/**
 * Leave draft room
 */
app.post("/draft-room/:roomId/leave", auth_1.authenticateUser, async (req, res) => {
    try {
        const { roomId } = req.params;
        const roomRef = realtime_system_1.RealtimeSystemService.db.collection("draft_rooms").doc(roomId);
        const roomDoc = await roomRef.get();
        if (!roomDoc.exists) {
            return res.status(404).json({ error: "Draft room not found" });
        }
        const roomData = roomDoc.data();
        if (!(roomData === null || roomData === void 0 ? void 0 : roomData.participants.includes(req.user.uid))) {
            return res.status(400).json({ error: "Not in this room" });
        }
        if ((roomData === null || roomData === void 0 ? void 0 : roomData.status) === "active") {
            return res.status(400).json({ error: "Cannot leave active draft" });
        }
        // Remove user from participants
        const updatedParticipants = roomData === null || roomData === void 0 ? void 0 : roomData.participants.filter((p) => p !== req.user.uid);
        await roomRef.update({
            participants: updatedParticipants,
            updatedAt: new Date()
        });
        // Trigger user left event
        await realtime_system_1.RealtimeSystemService.triggerEvent(`draft-room-${roomId}`, "user-left", {
            userId: req.user.uid,
            participants: updatedParticipants
        });
        return res.json({
            success: true,
            message: "Left draft room"
        });
    }
    catch (error) {
        functions.logger.error("Leave draft room error:", error);
        return res.status(500).json({ error: "Failed to leave draft room" });
    }
});
/**
 * Get Pusher authentication for private channels
 */
app.post("/pusher/auth", auth_1.authenticateUser, async (req, res) => {
    try {
        const { socket_id, channel_name } = req.body;
        if (!socket_id || !channel_name) {
            return res.status(400).json({ error: "Socket ID and channel name are required" });
        }
        // Verify user has access to the channel
        if (channel_name.startsWith("private-draft-room-")) {
            const roomId = channel_name.replace("private-draft-room-", "");
            const roomDoc = await realtime_system_1.RealtimeSystemService.db.collection("draft_rooms")
                .doc(roomId)
                .get();
            if (!roomDoc.exists) {
                return res.status(403).json({ error: "Room not found" });
            }
            const roomData = roomDoc.data();
            if (!(roomData === null || roomData === void 0 ? void 0 : roomData.participants.includes(req.user.uid))) {
                return res.status(403).json({ error: "Access denied" });
            }
        }
        // Generate Pusher auth signature (simplified)
        const auth = `${socket_id}:${channel_name}`;
        return res.json({
            auth: auth,
            channel_data: JSON.stringify({
                user_id: req.user.uid,
                user_info: {
                    email: req.user.email
                }
            })
        });
    }
    catch (error) {
        functions.logger.error("Pusher auth error:", error);
        return res.status(500).json({ error: "Failed to authenticate" });
    }
});
/**
 * Get real-time system health
 */
app.get("/health", async (req, res) => {
    try {
        const health = await realtime_system_1.RealtimeSystemService.getRealtimeSystemHealth();
        return res.json({
            success: true,
            health
        });
    }
    catch (error) {
        functions.logger.error("Real-time health check error:", error);
        return res.status(500).json({ error: "Health check failed" });
    }
});
//# sourceMappingURL=realtime.js.map