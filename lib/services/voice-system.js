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
exports.VoiceSystemService = exports.PERSONA_VOICES = void 0;
const axios_1 = __importDefault(require("axios"));
const functions = __importStar(require("firebase-functions/v1"));
const firebase_1 = require("../config/firebase");
// ElevenLabs API Configuration
const ELEVENLABS_API_KEY = process.env.ELEVENLABS_API_KEY;
const ELEVENLABS_BASE_URL = "https://api.elevenlabs.io/v1";
// Voice IDs for the 6 AI Personas (will be created/configured)
exports.PERSONA_VOICES = {
    ORACLE: {
        voiceId: "oracle_voice_id",
        name: "The Oracle",
        description: "Mystical, wise, prophetic tone",
        settings: {
            stability: 0.75,
            similarity_boost: 0.85,
            style: 0.6
        }
    },
    REBEL: {
        voiceId: "rebel_voice_id",
        name: "The Rebel",
        description: "Edgy, contrarian, confident tone",
        settings: {
            stability: 0.65,
            similarity_boost: 0.80,
            style: 0.8
        }
    },
    MENTOR: {
        voiceId: "mentor_voice_id",
        name: "The Mentor",
        description: "Patient, teaching, encouraging tone",
        settings: {
            stability: 0.80,
            similarity_boost: 0.75,
            style: 0.4
        }
    },
    ANALYST: {
        voiceId: "analyst_voice_id",
        name: "The Analyst",
        description: "Data-driven, precise, analytical tone",
        settings: {
            stability: 0.85,
            similarity_boost: 0.70,
            style: 0.3
        }
    },
    ROOKIE: {
        voiceId: "rookie_voice_id",
        name: "The Rookie",
        description: "Enthusiastic, energetic, learning tone",
        settings: {
            stability: 0.60,
            similarity_boost: 0.85,
            style: 0.9
        }
    },
    ZANE: {
        voiceId: "zane_voice_id",
        name: "Zane the AI Sports Reporter",
        description: "Professional broadcaster, dramatic, authoritative",
        settings: {
            stability: 0.75,
            similarity_boost: 0.80,
            style: 0.7
        }
    }
};
class VoiceSystemService {
    /**
     * Generate speech using ElevenLabs TTS
     */
    static async generateSpeech(text, persona, options = {}) {
        try {
            // Check cache first
            const cacheKey = options.cacheKey || this.generateCacheKey(text, persona);
            const cachedAudio = await this.getCachedVoice(cacheKey);
            if (cachedAudio) {
                return { audioData: cachedAudio, cacheKey };
            }
            const voiceConfig = exports.PERSONA_VOICES[persona];
            const response = await axios_1.default.post(`${ELEVENLABS_BASE_URL}/text-to-speech/${voiceConfig.voiceId}`, {
                text: text,
                model_id: "eleven_monolingual_v1",
                voice_settings: voiceConfig.settings
            }, {
                headers: {
                    "Accept": "audio/mpeg",
                    "Content-Type": "application/json",
                    "xi-api-key": ELEVENLABS_API_KEY
                },
                responseType: "arraybuffer"
            });
            // Convert to base64
            const audioBuffer = Buffer.from(response.data);
            const audioBase64 = audioBuffer.toString("base64");
            // Cache the audio
            await this.cacheVoice(cacheKey, audioBase64, { persona, text });
            return { audioData: audioBase64, cacheKey };
        }
        catch (error) {
            functions.logger.error("ElevenLabs TTS error:", error);
            throw new Error(`Voice generation failed: ${error}`);
        }
    }
    /**
     * Create custom voice for persona (voice cloning)
     */
    static async createPersonaVoice(persona, audioSamples) {
        try {
            const voiceConfig = exports.PERSONA_VOICES[persona];
            // Create form data for voice cloning
            const formData = new FormData();
            formData.append("name", voiceConfig.name);
            formData.append("description", voiceConfig.description);
            // Add audio samples
            audioSamples.forEach((sample, index) => {
                formData.append("files", new Blob([Buffer.from(sample)]), `sample_${index}.mp3`);
            });
            const response = await axios_1.default.post(`${ELEVENLABS_BASE_URL}/voices/add`, formData, {
                headers: {
                    "xi-api-key": ELEVENLABS_API_KEY,
                    "Content-Type": "multipart/form-data"
                }
            });
            const voiceId = response.data.voice_id;
            // Update voice configuration
            exports.PERSONA_VOICES[persona].voiceId = voiceId;
            // Store voice ID in Firestore
            await firebase_1.db.collection("voice_config").doc(persona).set({
                voiceId,
                name: voiceConfig.name,
                description: voiceConfig.description,
                settings: voiceConfig.settings,
                createdAt: new Date()
            });
            return voiceId;
        }
        catch (error) {
            functions.logger.error("Voice cloning error:", error);
            throw new Error(`Voice cloning failed: ${error}`);
        }
    }
    /**
     * Get available voices from ElevenLabs
     */
    static async getAvailableVoices() {
        try {
            const response = await axios_1.default.get(`${ELEVENLABS_BASE_URL}/voices`, {
                headers: {
                    "xi-api-key": ELEVENLABS_API_KEY
                }
            });
            return response.data.voices;
        }
        catch (error) {
            functions.logger.error("Get voices error:", error);
            throw new Error(`Failed to get voices: ${error}`);
        }
    }
    /**
     * Cache voice audio in Firebase Storage and Firestore
     */
    static async cacheVoice(cacheKey, audioBase64, metadata) {
        try {
            // Store in Firebase Storage
            const bucket = firebase_1.storage.bucket();
            const file = bucket.file(`voice-cache/${cacheKey}.mp3`);
            const audioBuffer = Buffer.from(audioBase64, "base64");
            await file.save(audioBuffer, {
                metadata: {
                    contentType: "audio/mpeg",
                    metadata: {
                        persona: metadata.persona,
                        textLength: metadata.text.length.toString(),
                        createdAt: new Date().toISOString()
                    }
                }
            });
            // Store metadata in Firestore
            await firebase_1.db.collection(firebase_1.COLLECTIONS.VOICE_CACHE).doc(cacheKey).set({
                persona: metadata.persona,
                text: metadata.text,
                textHash: this.hashText(metadata.text),
                audioSize: audioBuffer.length,
                storagePath: `voice-cache/${cacheKey}.mp3`,
                createdAt: new Date(),
                expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000) // 7 days
            });
        }
        catch (error) {
            functions.logger.error("Voice cache error:", error);
        }
    }
    /**
     * Get cached voice audio
     */
    static async getCachedVoice(cacheKey) {
        try {
            // Check Firestore metadata
            const cacheDoc = await firebase_1.db.collection(firebase_1.COLLECTIONS.VOICE_CACHE).doc(cacheKey).get();
            if (!cacheDoc.exists) {
                return null;
            }
            const cacheData = cacheDoc.data();
            const now = new Date();
            // Check if cache is expired
            if ((cacheData === null || cacheData === void 0 ? void 0 : cacheData.expiresAt) && cacheData.expiresAt.toDate() < now) {
                // Clean up expired cache
                await this.cleanupExpiredCache(cacheKey);
                return null;
            }
            // Get audio from Firebase Storage
            const bucket = firebase_1.storage.bucket();
            const file = bucket.file(cacheData === null || cacheData === void 0 ? void 0 : cacheData.storagePath);
            const [buffer] = await file.download();
            return buffer.toString("base64");
        }
        catch (error) {
            functions.logger.error("Get cached voice error:", error);
            return null;
        }
    }
    /**
     * Generate cache key for voice
     */
    static generateCacheKey(text, persona) {
        const textHash = this.hashText(text);
        return `${persona}_${textHash}`;
    }
    /**
     * Hash text for cache key
     */
    static hashText(text) {
        // Simple hash function (in production, use crypto.createHash)
        let hash = 0;
        for (let i = 0; i < text.length; i++) {
            const char = text.charCodeAt(i);
            hash = ((hash << 5) - hash) + char;
            hash = hash & hash; // Convert to 32-bit integer
        }
        return Math.abs(hash).toString(36);
    }
    /**
     * Clean up expired cache entries
     */
    static async cleanupExpiredCache(cacheKey) {
        try {
            // Delete from Firestore
            await firebase_1.db.collection(firebase_1.COLLECTIONS.VOICE_CACHE).doc(cacheKey).delete();
            // Delete from Storage
            const bucket = firebase_1.storage.bucket();
            const file = bucket.file(`voice-cache/${cacheKey}.mp3`);
            await file.delete();
        }
        catch (error) {
            functions.logger.error("Cache cleanup error:", error);
        }
    }
    /**
     * Get voice system health status
     */
    static async getVoiceSystemHealth() {
        try {
            // Test ElevenLabs API
            const voices = await this.getAvailableVoices();
            // Check cache statistics
            const cacheStats = await firebase_1.db.collection(firebase_1.COLLECTIONS.VOICE_CACHE)
                .orderBy("createdAt", "desc")
                .limit(10)
                .get();
            return {
                status: "healthy",
                elevenlabs: {
                    connected: true,
                    availableVoices: voices.length
                },
                cache: {
                    recentEntries: cacheStats.size,
                    totalSize: cacheStats.docs.reduce((sum, doc) => sum + (doc.data().audioSize || 0), 0)
                },
                personas: Object.keys(exports.PERSONA_VOICES).length,
                lastChecked: new Date().toISOString()
            };
        }
        catch (error) {
            return {
                status: "error",
                error: (error === null || error === void 0 ? void 0 : error.message) || "Unknown error",
                lastChecked: new Date().toISOString()
            };
        }
    }
    /**
     * Batch generate voices for common phrases
     */
    static async preGenerateCommonPhrases() {
        const commonPhrases = [
            "Hello! I'm here to help with your fantasy football decisions.",
            "Let me analyze the data for you.",
            "Based on the current matchups, here's my recommendation.",
            "That's an interesting question. Let me think about it.",
            "I'd be happy to help you with that lineup decision."
        ];
        const personas = Object.keys(exports.PERSONA_VOICES);
        for (const persona of personas) {
            for (const phrase of commonPhrases) {
                try {
                    await this.generateSpeech(phrase, persona);
                    functions.logger.info(`Pre-generated voice for ${persona}: ${phrase.substring(0, 30)}...`);
                }
                catch (error) {
                    functions.logger.error(`Failed to pre-generate voice for ${persona}:`, error);
                }
            }
        }
    }
}
exports.VoiceSystemService = VoiceSystemService;
//# sourceMappingURL=voice-system.js.map