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
exports.sidekickSelectionManager = exports.SidekickSelectionManager = void 0;
const admin = __importStar(require("firebase-admin"));
const firebase_functions_1 = require("firebase-functions");
class SidekickSelectionManager {
    constructor() {
        this.db = admin.firestore();
    }
    /**
     * Get all available sidekicks based on user's subscription tier
     */
    async getAvailableSidekicks(userId, subscriptionTier = 'rookie') {
        try {
            const sidekicksRef = this.db.collection('sidekicks');
            let query = sidekicksRef.where('isActive', '==', true);
            // Filter by subscription tier - ROOKIE, PRO, CHAMPION
            if (subscriptionTier === 'rookie') {
                query = query.where('pricing.tier', '==', 'rookie');
            }
            else if (subscriptionTier === 'pro') {
                query = query.where('pricing.tier', 'in', ['rookie', 'pro']);
            }
            // Champion users get all sidekicks
            const snapshot = await query.get();
            const sidekicks = [];
            snapshot.forEach(doc => {
                sidekicks.push(Object.assign({ id: doc.id }, doc.data()));
            });
            firebase_functions_1.logger.info(`Retrieved ${sidekicks.length} available sidekicks for user ${userId}`);
            return sidekicks.sort((a, b) => a.name.localeCompare(b.name));
        }
        catch (error) {
            firebase_functions_1.logger.error('Error getting available sidekicks:', error);
            throw new Error('Failed to retrieve available sidekicks');
        }
    }
    /**
     * Get recommended sidekicks based on user context
     */
    async getRecommendedSidekicks(userId, context) {
        var _a;
        try {
            const availableSidekicks = await this.getAvailableSidekicks(userId, ((_a = context.currentSubscription) === null || _a === void 0 ? void 0 : _a.tier) || 'free');
            // Score sidekicks based on user preferences
            const scoredSidekicks = availableSidekicks.map(sidekick => {
                var _a, _b, _c;
                let score = 0;
                // Score based on preferred sports
                if (((_a = context.preferredSports) === null || _a === void 0 ? void 0 : _a.length) > 0) {
                    const sportsMatch = sidekick.sports.filter(sport => context.preferredSports.includes(sport)).length;
                    score += sportsMatch * 10;
                }
                // Score based on subscription tier match
                if (sidekick.pricing.tier === ((_b = context.currentSubscription) === null || _b === void 0 ? void 0 : _b.tier)) {
                    score += 5;
                }
                // Boost active features for premium users
                if (((_c = context.currentSubscription) === null || _c === void 0 ? void 0 : _c.tier) !== 'free') {
                    if (sidekick.features.voice)
                        score += 3;
                    if (sidekick.features.realtime)
                        score += 3;
                }
                return { sidekick, score };
            });
            // Return top 5 recommendations
            return scoredSidekicks
                .sort((a, b) => b.score - a.score)
                .slice(0, 5)
                .map(item => item.sidekick);
        }
        catch (error) {
            firebase_functions_1.logger.error('Error getting recommended sidekicks:', error);
            throw new Error('Failed to generate recommendations');
        }
    }
    /**
     * NEW: Select a sidekick with preferred name
     */
    async selectSidekickWithName(userId, selectionData, subscriptionTier = 'rookie') {
        try {
            // Validate sidekick exists and is available to user
            const availableSidekicks = await this.getAvailableSidekicks(userId, subscriptionTier);
            const selectedSidekick = availableSidekicks.find(s => s.id === selectionData.sidekickId);
            if (!selectedSidekick) {
                throw new Error('Sidekick not found or not available for your subscription tier');
            }
            // Create selection with preferred name
            const selection = {
                userId,
                selectedSidekickId: selectionData.sidekickId,
                selectionDate: admin.firestore.Timestamp.now(),
                isActive: true,
                preferences: selectionData.preferences || {
                    notifications: true,
                    voiceEnabled: false,
                    realtimeUpdates: false,
                },
                subscriptionTier,
                preferredName: selectionData.preferredName // Store the preferred name
            };
            // Store in Firestore
            const selectionRef = this.db.collection('userSidekickSelections').doc(userId);
            await selectionRef.set(selection, { merge: true });
            // Update user preferences with selected persona and preferred name
            const userRef = this.db.collection('users').doc(userId);
            await userRef.update({
                'preferences.selectedPersona': selectionData.sidekickId,
                'preferences.preferredName': selectionData.preferredName,
                updatedAt: admin.firestore.Timestamp.now()
            });
            firebase_functions_1.logger.info(`User ${userId} selected sidekick ${selectionData.sidekickId} with preferred name: ${selectionData.preferredName}`);
            return selection;
        }
        catch (error) {
            firebase_functions_1.logger.error('Error selecting sidekick with preferred name:', error);
            throw error;
        }
    }
    /**
     * NEW: Update preferred name for existing sidekick selection
     */
    async updatePreferredName(userId, preferredName) {
        try {
            const batch = this.db.batch();
            // Update user preferences
            const userRef = this.db.collection('users').doc(userId);
            batch.update(userRef, {
                'preferences.preferredName': preferredName,
                updatedAt: admin.firestore.Timestamp.now()
            });
            // Update sidekick selection
            const selectionRef = this.db.collection('userSidekickSelections').doc(userId);
            batch.update(selectionRef, {
                preferredName: preferredName,
                updatedAt: admin.firestore.Timestamp.now()
            });
            await batch.commit();
            firebase_functions_1.logger.info(`Updated preferred name to "${preferredName}" for user ${userId}`);
        }
        catch (error) {
            firebase_functions_1.logger.error('Error updating preferred name:', error);
            throw new Error('Failed to update preferred name');
        }
    }
    /**
     * NEW: Get user's current sidekick selection with preferred name
     */
    async getCurrentSelection(userId) {
        try {
            const selectionDoc = await this.db
                .collection('userSidekickSelections')
                .doc(userId)
                .get();
            if (!selectionDoc.exists) {
                return null;
            }
            return selectionDoc.data();
        }
        catch (error) {
            firebase_functions_1.logger.error('Error getting current selection:', error);
            throw new Error('Failed to retrieve current selection');
        }
    }
    /**
     * Get user's sidekick selection status
     */
    async getUserSelectionStatus(userId) {
        try {
            const selection = await this.getCurrentSelection(userId);
            if (!selection || !selection.isActive) {
                return { hasSelection: false };
            }
            // Get sidekick details
            const sidekickDoc = await this.db
                .collection('sidekicks')
                .doc(selection.selectedSidekickId)
                .get();
            if (!sidekickDoc.exists) {
                return { hasSelection: false };
            }
            return {
                hasSelection: true,
                currentSidekick: Object.assign({ id: sidekickDoc.id }, sidekickDoc.data()),
                selectionData: selection
            };
        }
        catch (error) {
            firebase_functions_1.logger.error('Error getting user selection status:', error);
            throw new Error('Failed to get selection status');
        }
    }
}
exports.SidekickSelectionManager = SidekickSelectionManager;
// Export singleton instance
exports.sidekickSelectionManager = new SidekickSelectionManager();
//# sourceMappingURL=sidekickSelectionManager.js.map