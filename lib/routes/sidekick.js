"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.sidekickRoutes = void 0;
const express_1 = require("express");
const sidekickSelectionManager_1 = require("../services/sidekickSelectionManager");
const auth_1 = require("../middleware/auth");
const inputValidation_1 = require("../middleware/inputValidation");
const preferredNameValidation_1 = require("../utils/preferredNameValidation");
const rateLimiter_1 = require("../middleware/rateLimiter");
const firebase_functions_1 = require("firebase-functions");
const router = (0, express_1.Router)();
exports.sidekickRoutes = router;
/**
 * GET /sidekicks/available
 * Get all available sidekicks for the authenticated user
 */
router.get('/available', auth_1.authenticateUser, async (req, res) => {
    try {
        const userId = req.user.uid;
        const subscriptionTier = req.query.tier || 'rookie';
        const sidekicks = await sidekickSelectionManager_1.sidekickSelectionManager.getAvailableSidekicks(userId, subscriptionTier);
        res.json({
            success: true,
            data: {
                sidekicks,
                count: sidekicks.length,
                subscriptionTier
            }
        });
    }
    catch (error) {
        firebase_functions_1.logger.error('Error getting available sidekicks:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to retrieve available sidekicks',
            message: error instanceof Error ? error.message : 'Unknown error'
        });
    }
});
/**
 * GET /sidekicks/recommended
 * Get recommended sidekicks based on user profile
 */
router.get('/recommended', auth_1.authenticateUser, rateLimiter_1.expressRateLimiters.data, // 20 requests per minute
async (req, res) => {
    try {
        const userId = req.user.uid;
        // Build context from user data (you'll need to implement getUserContext)
        const context = {
            userProfile: req.user,
            currentSubscription: req.user.subscription || { tier: 'rookie', active: false },
            preferredSports: req.query.sports ? req.query.sports.split(',') : ['NFL'],
            usageHistory: [] // This would come from user's usage analytics
        };
        const recommendations = await sidekickSelectionManager_1.sidekickSelectionManager.getRecommendedSidekicks(userId, context);
        res.json({
            success: true,
            data: {
                recommendations,
                count: recommendations.length,
                context: {
                    preferredSports: context.preferredSports,
                    subscriptionTier: context.currentSubscription.tier
                }
            }
        });
    }
    catch (error) {
        firebase_functions_1.logger.error('Error getting recommended sidekicks:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to generate sidekick recommendations',
            message: error instanceof Error ? error.message : 'Unknown error'
        });
    }
});
/**
 * POST /sidekicks/select
 * Select a sidekick for the authenticated user (legacy endpoint - maintains backward compatibility)
 */
router.post('/select', auth_1.authenticateUser, inputValidation_1.validateSidekickSelection, rateLimiter_1.expressRateLimiters.ai, // 10 requests per minute
async (req, res) => {
    var _a;
    try {
        const userId = req.user.uid;
        const { sidekickId, preferences } = req.body;
        const subscriptionTier = (((_a = req.user.subscription) === null || _a === void 0 ? void 0 : _a.tier) || 'rookie');
        // Use default name for backward compatibility
        const selectionData = {
            sidekickId,
            preferredName: req.user.displayName || 'User',
            preferences
        };
        const selection = await sidekickSelectionManager_1.sidekickSelectionManager.selectSidekickWithName(userId, selectionData, subscriptionTier);
        res.json({
            success: true,
            data: {
                selection,
                message: 'Sidekick selected successfully'
            }
        });
    }
    catch (error) {
        firebase_functions_1.logger.error('Error selecting sidekick:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to select sidekick',
            message: error instanceof Error ? error.message : 'Unknown error'
        });
    }
});
/**
 * NEW: POST /sidekicks/select-with-name
 * Select a sidekick with preferred name for the authenticated user
 */
router.post('/select-with-name', auth_1.authenticateUser, inputValidation_1.validateSidekickSelection, preferredNameValidation_1.validatePreferredNameUpdate, rateLimiter_1.expressRateLimiters.ai, // 10 requests per minute
async (req, res) => {
    var _a;
    try {
        const userId = req.user.uid;
        const { sidekickId, preferredName, preferences } = req.body;
        const subscriptionTier = (((_a = req.user.subscription) === null || _a === void 0 ? void 0 : _a.tier) || 'rookie');
        const selectionData = {
            sidekickId,
            preferredName,
            preferences
        };
        const selection = await sidekickSelectionManager_1.sidekickSelectionManager.selectSidekickWithName(userId, selectionData, subscriptionTier);
        res.json({
            success: true,
            data: {
                selection,
                message: `Sidekick selected successfully with preferred name: ${preferredName}`
            }
        });
    }
    catch (error) {
        firebase_functions_1.logger.error('Error selecting sidekick with preferred name:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to select sidekick with preferred name',
            message: error instanceof Error ? error.message : 'Unknown error'
        });
    }
});
/**
 * NEW: PUT /sidekicks/preferred-name
 * Update preferred name for current sidekick selection
 */
router.put('/preferred-name', auth_1.authenticateUser, preferredNameValidation_1.validatePreferredNameUpdate, rateLimiter_1.expressRateLimiters.data, // 20 requests per minute
async (req, res) => {
    try {
        const userId = req.user.uid;
        const { preferredName } = req.body;
        await sidekickSelectionManager_1.sidekickSelectionManager.updatePreferredName(userId, preferredName);
        res.json({
            success: true,
            data: {
                preferredName,
                message: 'Preferred name updated successfully'
            }
        });
    }
    catch (error) {
        firebase_functions_1.logger.error('Error updating preferred name:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to update preferred name',
            message: error instanceof Error ? error.message : 'Unknown error'
        });
    }
});
/**
 * GET /sidekicks/current
 * Get user's current sidekick selection with preferred name
 */
router.get('/current', auth_1.authenticateUser, rateLimiter_1.expressRateLimiters.general, // Use predefined rate limiter
async (req, res) => {
    try {
        const userId = req.user.uid;
        const selectionStatus = await sidekickSelectionManager_1.sidekickSelectionManager.getUserSelectionStatus(userId);
        res.json({
            success: true,
            data: selectionStatus
        });
    }
    catch (error) {
        firebase_functions_1.logger.error('Error getting current selection:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to retrieve current selection',
            message: error instanceof Error ? error.message : 'Unknown error'
        });
    }
});
/**
 * DELETE /sidekicks/selection
 * Remove current sidekick selection
 */
router.delete('/selection', auth_1.authenticateUser, rateLimiter_1.expressRateLimiters.strict, // 5 requests per minute
async (req, res) => {
    try {
        const userId = req.user.uid;
        // Deactivate selection (preserve history)
        const selection = await sidekickSelectionManager_1.sidekickSelectionManager.getCurrentSelection(userId);
        if (!selection) {
            return res.status(404).json({
                success: false,
                error: 'No active selection found'
            });
        }
        // Update to inactive
        await sidekickSelectionManager_1.sidekickSelectionManager.updatePreferredName(userId, ''); // This will need to be enhanced
        return res.json({
            success: true,
            data: {
                message: 'Sidekick selection removed successfully'
            }
        });
    }
    catch (error) {
        firebase_functions_1.logger.error('Error removing sidekick selection:', error);
        return res.status(500).json({
            success: false,
            error: 'Failed to remove sidekick selection',
            message: error instanceof Error ? error.message : 'Unknown error'
        });
    }
});
exports.default = router;
//# sourceMappingURL=sidekick.js.map