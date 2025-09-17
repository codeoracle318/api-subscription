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
exports.VoiceSessionManager = void 0;
const admin = __importStar(require("firebase-admin"));
const db = admin.firestore();
class VoiceSessionManager {
    // Start a new voice session with race condition protection
    static async startSession(userId, personaId, audioData) {
        try {
            // Check for existing active sessions
            const activeSessions = await this.getActiveSessions(userId);
            if (activeSessions.length >= this.MAX_CONCURRENT_SESSIONS) {
                // Clean up old sessions first
                await this.cleanupExpiredSessions(userId);
                // Check again after cleanup
                const activeAfterCleanup = await this.getActiveSessions(userId);
                if (activeAfterCleanup.length >= this.MAX_CONCURRENT_SESSIONS) {
                    return {
                        success: false,
                        error: "Maximum concurrent voice sessions reached. Please wait for current sessions to complete."
                    };
                }
            }
            // Generate unique session ID
            const sessionId = `voice_${userId}_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
            // Create session with atomic write
            const sessionData = {
                userId,
                sessionId,
                personaId,
                status: "active",
                startTime: new Date(),
                lastActivity: new Date(),
                audioBuffer: audioData
            };
            // Use transaction to ensure atomicity
            await db.runTransaction(async (transaction) => {
                const sessionRef = db.collection("voice_sessions").doc(sessionId);
                // Check if session already exists (shouldn't happen with our ID generation)
                const existingSession = await transaction.get(sessionRef);
                if (existingSession.exists) {
                    throw new Error("Session ID collision detected");
                }
                // Create the session
                transaction.set(sessionRef, sessionData);
                // Update user's active session count
                const userStatsRef = db.collection("user_stats").doc(userId);
                transaction.set(userStatsRef, {
                    activeVoiceSessions: admin.firestore.FieldValue.increment(1),
                    lastVoiceActivity: new Date()
                }, { merge: true });
            });
            console.log(`Voice session started: ${sessionId} for user ${userId}`);
            return {
                success: true,
                sessionId
            };
        }
        catch (error) {
            console.error("Error starting voice session:", error);
            return {
                success: false,
                error: (error === null || error === void 0 ? void 0 : error.message) || "Unknown error" || "Failed to start voice session"
            };
        }
    }
    // Acquire processing lock for a session
    static async acquireProcessingLock(sessionId, processingId) {
        try {
            await db.runTransaction(async (transaction) => {
                const sessionRef = db.collection("voice_sessions").doc(sessionId);
                const sessionDoc = await transaction.get(sessionRef);
                if (!sessionDoc.exists) {
                    throw new Error("Session not found");
                }
                const sessionData = sessionDoc.data();
                // Check if session is already being processed
                if (sessionData.processingLock) {
                    const lockAge = Date.now() - new Date(sessionData.lastActivity).getTime();
                    // If lock is old, we can take over
                    if (lockAge < this.PROCESSING_TIMEOUT) {
                        throw new Error("Session is already being processed");
                    }
                }
                // Check session timeout
                const sessionAge = Date.now() - new Date(sessionData.startTime).getTime();
                if (sessionAge > this.SESSION_TIMEOUT) {
                    throw new Error("Session has expired");
                }
                // Acquire the lock
                transaction.update(sessionRef, {
                    processingLock: processingId,
                    status: "processing",
                    lastActivity: new Date()
                });
                return true;
            });
            return { success: true };
        }
        catch (error) {
            console.error("Error acquiring processing lock:", error);
            return {
                success: false,
                error: (error === null || error === void 0 ? void 0 : error.message) || "Unknown error" || "Failed to acquire processing lock"
            };
        }
    }
    // Release processing lock
    static async releaseProcessingLock(sessionId, processingId, status = "completed") {
        try {
            await db.runTransaction(async (transaction) => {
                const sessionRef = db.collection("voice_sessions").doc(sessionId);
                const sessionDoc = await transaction.get(sessionRef);
                if (!sessionDoc.exists) {
                    return; // Session already cleaned up
                }
                const sessionData = sessionDoc.data();
                // Only release if we own the lock
                if (sessionData.processingLock === processingId) {
                    transaction.update(sessionRef, {
                        processingLock: admin.firestore.FieldValue.delete(),
                        status,
                        lastActivity: new Date()
                    });
                }
            });
        }
        catch (error) {
            console.error("Error releasing processing lock:", error);
        }
    }
    // End a voice session
    static async endSession(sessionId, userId) {
        try {
            await db.runTransaction(async (transaction) => {
                const sessionRef = db.collection("voice_sessions").doc(sessionId);
                const sessionDoc = await transaction.get(sessionRef);
                if (!sessionDoc.exists) {
                    return; // Already ended
                }
                const sessionData = sessionDoc.data();
                // Verify ownership
                if (sessionData.userId !== userId) {
                    throw new Error("Unauthorized session access");
                }
                // Delete the session
                transaction.delete(sessionRef);
                // Update user stats
                const userStatsRef = db.collection("user_stats").doc(userId);
                transaction.set(userStatsRef, {
                    activeVoiceSessions: admin.firestore.FieldValue.increment(-1),
                    totalVoiceSessions: admin.firestore.FieldValue.increment(1)
                }, { merge: true });
            });
            console.log(`Voice session ended: ${sessionId}`);
        }
        catch (error) {
            console.error("Error ending voice session:", error);
        }
    }
    // Get active sessions for a user
    static async getActiveSessions(userId) {
        try {
            const snapshot = await db.collection("voice_sessions")
                .where("userId", "==", userId)
                .where("status", "in", ["active", "processing"])
                .get();
            return snapshot.docs.map(doc => doc.data());
        }
        catch (error) {
            console.error("Error getting active sessions:", error);
            return [];
        }
    }
    // Clean up expired sessions
    static async cleanupExpiredSessions(userId) {
        try {
            const now = new Date();
            const expiredTime = new Date(now.getTime() - this.SESSION_TIMEOUT);
            let query = db.collection("voice_sessions")
                .where("lastActivity", "<", expiredTime);
            if (userId) {
                query = query.where("userId", "==", userId);
            }
            const expiredSessions = await query.limit(100).get();
            if (expiredSessions.empty) {
                return 0;
            }
            // Clean up in batches
            const batch = db.batch();
            const userUpdates = new Map();
            expiredSessions.docs.forEach(doc => {
                const sessionData = doc.data();
                batch.delete(doc.ref);
                // Track user session count updates
                const currentCount = userUpdates.get(sessionData.userId) || 0;
                userUpdates.set(sessionData.userId, currentCount + 1);
            });
            // Update user stats
            userUpdates.forEach((count, userId) => {
                const userStatsRef = db.collection("user_stats").doc(userId);
                batch.set(userStatsRef, {
                    activeVoiceSessions: admin.firestore.FieldValue.increment(-count)
                }, { merge: true });
            });
            await batch.commit();
            console.log(`Cleaned up ${expiredSessions.size} expired voice sessions`);
            return expiredSessions.size;
        }
        catch (error) {
            console.error("Error cleaning up expired sessions:", error);
            return 0;
        }
    }
    // Get session status
    static async getSessionStatus(sessionId) {
        try {
            const sessionDoc = await db.collection("voice_sessions").doc(sessionId).get();
            if (!sessionDoc.exists) {
                return null;
            }
            return sessionDoc.data();
        }
        catch (error) {
            console.error("Error getting session status:", error);
            return null;
        }
    }
    // Update session activity
    static async updateSessionActivity(sessionId) {
        try {
            await db.collection("voice_sessions").doc(sessionId).update({
                lastActivity: new Date()
            });
        }
        catch (error) {
            console.error("Error updating session activity:", error);
        }
    }
    // Check if user can start new session
    static async canStartNewSession(userId) {
        try {
            const activeSessions = await this.getActiveSessions(userId);
            if (activeSessions.length >= this.MAX_CONCURRENT_SESSIONS) {
                return {
                    canStart: false,
                    reason: `Maximum concurrent sessions (${this.MAX_CONCURRENT_SESSIONS}) reached`
                };
            }
            // Check for recent session activity (rate limiting)
            const recentSessions = activeSessions.filter(session => {
                const timeSinceStart = Date.now() - new Date(session.startTime).getTime();
                return timeSinceStart < 60000; // 1 minute
            });
            if (recentSessions.length >= 2) {
                return {
                    canStart: false,
                    reason: "Too many sessions started recently. Please wait a moment."
                };
            }
            return { canStart: true };
        }
        catch (error) {
            console.error("Error checking session eligibility:", error);
            return {
                canStart: false,
                reason: "Unable to verify session eligibility"
            };
        }
    }
}
exports.VoiceSessionManager = VoiceSessionManager;
VoiceSessionManager.SESSION_TIMEOUT = 5 * 60 * 1000; // 5 minutes
VoiceSessionManager.PROCESSING_TIMEOUT = 30 * 1000; // 30 seconds
VoiceSessionManager.MAX_CONCURRENT_SESSIONS = 3; // Per user
//# sourceMappingURL=voiceSessionManager.js.map