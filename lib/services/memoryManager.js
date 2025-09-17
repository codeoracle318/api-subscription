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
exports.MemoryManager = void 0;
const admin = __importStar(require("firebase-admin"));
const db = admin.firestore();
class MemoryManager {
    // Initialize memory monitoring
    static initialize() {
        console.log("Initializing memory manager...");
        // Start memory monitoring
        this.startMemoryMonitoring();
        // Set up cleanup intervals
        setInterval(() => {
            this.cleanupExpiredSessions();
        }, 60 * 1000); // Every minute
        // Set up garbage collection hints
        setInterval(() => {
            this.suggestGarbageCollection();
        }, 2 * 60 * 1000); // Every 2 minutes
        console.log("Memory manager initialized");
    }
    // Start memory monitoring
    static startMemoryMonitoring() {
        if (this.memoryMonitorInterval) {
            clearInterval(this.memoryMonitorInterval);
        }
        this.memoryMonitorInterval = setInterval(() => {
            this.monitorMemoryUsage();
        }, this.MONITOR_INTERVAL);
    }
    // Monitor memory usage
    static async monitorMemoryUsage() {
        try {
            const memUsage = process.memoryUsage();
            const usage = {
                timestamp: new Date(),
                heapUsed: memUsage.heapUsed,
                heapTotal: memUsage.heapTotal,
                external: memUsage.external,
                rss: memUsage.rss,
                arrayBuffers: memUsage.arrayBuffers || 0
            };
            // Log memory usage
            console.log(`Memory Usage - Heap: ${Math.round(usage.heapUsed / 1024 / 1024)}MB / ${Math.round(usage.heapTotal / 1024 / 1024)}MB, RSS: ${Math.round(usage.rss / 1024 / 1024)}MB`);
            // Check for memory pressure
            if (usage.heapUsed > this.MEMORY_THRESHOLD) {
                console.warn(`High memory usage detected: ${Math.round(usage.heapUsed / 1024 / 1024)}MB`);
                await this.handleMemoryPressure();
            }
            // Store memory metrics (sample every 5 minutes)
            if (Date.now() % (5 * 60 * 1000) < this.MONITOR_INTERVAL) {
                await this.storeMemoryMetrics(usage);
            }
        }
        catch (error) {
            console.error("Memory monitoring error:", error);
        }
    }
    // Handle memory pressure
    static async handleMemoryPressure() {
        console.log("Handling memory pressure...");
        // 1. Clean up expired voice sessions
        const cleanedSessions = this.cleanupExpiredSessions();
        console.log(`Cleaned up ${cleanedSessions} expired voice sessions`);
        // 2. Clear old cache entries
        try {
            const { CacheManager } = await Promise.resolve().then(() => __importStar(require("./cacheManager")));
            await CacheManager.cleanup();
        }
        catch (error) {
            console.error("Error cleaning cache during memory pressure:", error);
        }
        // 3. Force garbage collection if available
        this.forceGarbageCollection();
        // 4. Log memory usage after cleanup
        const memUsage = process.memoryUsage();
        console.log(`Memory after cleanup - Heap: ${Math.round(memUsage.heapUsed / 1024 / 1024)}MB`);
    }
    // Create voice processing session
    static createVoiceSession(sessionId, audioBuffer) {
        const session = {
            sessionId,
            audioBuffer,
            startTime: new Date(),
            lastActivity: new Date(),
            cleanup: () => {
                // Cleanup function to release resources
                if (session.audioBuffer) {
                    session.audioBuffer = undefined;
                }
                if (session.processedData) {
                    session.processedData = undefined;
                }
            }
        };
        this.voiceSessions.set(sessionId, session);
        console.log(`Created voice session: ${sessionId}, Total sessions: ${this.voiceSessions.size}`);
        return session;
    }
    // Update voice session activity
    static updateVoiceSessionActivity(sessionId) {
        const session = this.voiceSessions.get(sessionId);
        if (session) {
            session.lastActivity = new Date();
        }
    }
    // Set processed data for voice session
    static setVoiceSessionData(sessionId, data) {
        const session = this.voiceSessions.get(sessionId);
        if (session) {
            session.processedData = data;
            session.lastActivity = new Date();
        }
    }
    // Clean up voice session
    static cleanupVoiceSession(sessionId) {
        const session = this.voiceSessions.get(sessionId);
        if (session) {
            // Call cleanup function if available
            if (session.cleanup) {
                session.cleanup();
            }
            // Remove from map
            this.voiceSessions.delete(sessionId);
            console.log(`Cleaned up voice session: ${sessionId}, Remaining sessions: ${this.voiceSessions.size}`);
            return true;
        }
        return false;
    }
    // Clean up expired voice sessions
    static cleanupExpiredSessions() {
        const now = new Date();
        let cleanedCount = 0;
        for (const [sessionId, session] of this.voiceSessions.entries()) {
            const timeSinceActivity = now.getTime() - session.lastActivity.getTime();
            if (timeSinceActivity > this.SESSION_TIMEOUT) {
                this.cleanupVoiceSession(sessionId);
                cleanedCount++;
            }
        }
        if (cleanedCount > 0) {
            console.log(`Cleaned up ${cleanedCount} expired voice sessions`);
        }
        return cleanedCount;
    }
    // Get voice session
    static getVoiceSession(sessionId) {
        return this.voiceSessions.get(sessionId);
    }
    // Get all active voice sessions
    static getActiveVoiceSessions() {
        return Array.from(this.voiceSessions.values());
    }
    // Suggest garbage collection
    static suggestGarbageCollection() {
        const memUsage = process.memoryUsage();
        const heapUsagePercent = (memUsage.heapUsed / memUsage.heapTotal) * 100;
        // Suggest GC if heap usage is above 70%
        if (heapUsagePercent > 70) {
            console.log(`High heap usage (${Math.round(heapUsagePercent)}%), suggesting garbage collection`);
            this.forceGarbageCollection();
        }
    }
    // Force garbage collection if available
    static forceGarbageCollection() {
        if (global.gc) {
            console.log("Forcing garbage collection...");
            global.gc();
            const memUsage = process.memoryUsage();
            console.log(`Memory after GC - Heap: ${Math.round(memUsage.heapUsed / 1024 / 1024)}MB`);
        }
        else {
            console.log("Garbage collection not available (run with --expose-gc flag)");
        }
    }
    // Store memory metrics
    static async storeMemoryMetrics(usage) {
        try {
            await db.collection("memory_metrics").add(Object.assign(Object.assign({}, usage), { activeSessions: this.voiceSessions.size, sessionDetails: Array.from(this.voiceSessions.values()).map(session => ({
                    sessionId: session.sessionId,
                    age: Date.now() - session.startTime.getTime(),
                    hasAudioBuffer: !!session.audioBuffer,
                    hasProcessedData: !!session.processedData
                })) }));
        }
        catch (error) {
            console.error("Error storing memory metrics:", error);
        }
    }
    // Get memory statistics
    static getMemoryStats() {
        const memUsage = process.memoryUsage();
        return {
            current: {
                heapUsed: Math.round(memUsage.heapUsed / 1024 / 1024),
                heapTotal: Math.round(memUsage.heapTotal / 1024 / 1024),
                rss: Math.round(memUsage.rss / 1024 / 1024),
                external: Math.round(memUsage.external / 1024 / 1024),
                arrayBuffers: Math.round((memUsage.arrayBuffers || 0) / 1024 / 1024)
            },
            sessions: {
                active: this.voiceSessions.size,
                details: Array.from(this.voiceSessions.values()).map(session => ({
                    sessionId: session.sessionId,
                    ageMinutes: Math.round((Date.now() - session.startTime.getTime()) / 60000),
                    hasAudioBuffer: !!session.audioBuffer,
                    hasProcessedData: !!session.processedData
                }))
            },
            thresholds: {
                memoryThresholdMB: Math.round(this.MEMORY_THRESHOLD / 1024 / 1024),
                sessionTimeoutMinutes: Math.round(this.SESSION_TIMEOUT / 60000)
            }
        };
    }
    // Clean up all resources
    static cleanup() {
        console.log("Cleaning up memory manager...");
        // Stop monitoring
        if (this.memoryMonitorInterval) {
            clearInterval(this.memoryMonitorInterval);
            this.memoryMonitorInterval = null;
        }
        // Clean up all voice sessions
        for (const sessionId of this.voiceSessions.keys()) {
            this.cleanupVoiceSession(sessionId);
        }
        console.log("Memory manager cleanup completed");
    }
    // Create safe buffer from audio data
    static createSafeAudioBuffer(audioData) {
        try {
            if (typeof audioData === "string") {
                // Convert base64 to ArrayBuffer
                const binaryString = atob(audioData);
                const bytes = new Uint8Array(binaryString.length);
                for (let i = 0; i < binaryString.length; i++) {
                    bytes[i] = binaryString.charCodeAt(i);
                }
                return bytes.buffer;
            }
            else if (audioData instanceof ArrayBuffer) {
                return audioData;
            }
            return null;
        }
        catch (error) {
            console.error("Error creating audio buffer:", error);
            return null;
        }
    }
    // Release audio buffer safely
    static releaseAudioBuffer(buffer) {
        if (buffer) {
            // In Node.js, ArrayBuffers are garbage collected automatically
            // Just remove the reference
            buffer = undefined;
        }
    }
    // Monitor specific function for memory leaks
    static monitorFunction(functionName, fn) {
        return async () => {
            const startMemory = process.memoryUsage();
            const startTime = Date.now();
            try {
                const result = await fn();
                const endMemory = process.memoryUsage();
                const endTime = Date.now();
                const memoryDelta = endMemory.heapUsed - startMemory.heapUsed;
                const duration = endTime - startTime;
                // Log if significant memory increase
                if (memoryDelta > 10 * 1024 * 1024) { // 10MB
                    console.warn(`Function ${functionName} increased memory by ${Math.round(memoryDelta / 1024 / 1024)}MB in ${duration}ms`);
                }
                return result;
            }
            catch (error) {
                console.error(`Function ${functionName} failed:`, error);
                throw error;
            }
        };
    }
}
exports.MemoryManager = MemoryManager;
MemoryManager.voiceSessions = new Map();
MemoryManager.memoryMonitorInterval = null;
MemoryManager.MEMORY_THRESHOLD = 512 * 1024 * 1024; // 512MB
MemoryManager.SESSION_TIMEOUT = 5 * 60 * 1000; // 5 minutes
MemoryManager.MONITOR_INTERVAL = 30 * 1000; // 30 seconds
//# sourceMappingURL=memoryManager.js.map