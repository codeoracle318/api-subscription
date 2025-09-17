"use strict";
/**
 * Preferred Name Validation Utility
 * Validates and sanitizes user preferred names for SideKick interactions
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.validatePreferredNameUpdate = exports.sanitizeDisplayName = exports.validatePreferredName = void 0;
/**
 * Validates a preferred name for SideKick usage
 */
function validatePreferredName(name) {
    const errors = [];
    if (!name || typeof name !== 'string') {
        errors.push('Name is required and must be a string');
        return { isValid: false, errors };
    }
    const trimmedName = name.trim();
    if (trimmedName.length === 0) {
        errors.push('Name cannot be empty');
    }
    if (trimmedName.length > 50) {
        errors.push('Name must be 50 characters or less');
    }
    if (trimmedName.length < 2) {
        errors.push('Name must be at least 2 characters');
    }
    // Check for inappropriate content (basic filter)
    const inappropriatePatterns = [
        /\b(fuck|shit|damn|bitch|ass|hell)\b/i,
        /\b(admin|system|bot|test)\b/i
    ];
    for (const pattern of inappropriatePatterns) {
        if (pattern.test(trimmedName)) {
            errors.push('Name contains inappropriate content');
            break;
        }
    }
    // Check for valid characters (letters, numbers, spaces, basic punctuation)
    if (!/^[a-zA-Z0-9\s\-'\.]+$/.test(trimmedName)) {
        errors.push('Name contains invalid characters');
    }
    const isValid = errors.length === 0;
    return {
        isValid,
        sanitizedName: isValid ? trimmedName : undefined,
        errors
    };
}
exports.validatePreferredName = validatePreferredName;
/**
 * Sanitizes a name for safe display
 */
function sanitizeDisplayName(name) {
    if (!name || typeof name !== 'string') {
        return 'User';
    }
    return name.trim().substring(0, 50);
}
exports.sanitizeDisplayName = sanitizeDisplayName;
/**
 * Middleware to validate preferred name updates
 */
const validatePreferredNameUpdate = (req, res, next) => {
    const { preferredName } = req.body;
    if (!preferredName) {
        res.status(400).json({
            error: 'Preferred name is required',
            field: 'preferredName'
        });
        return;
    }
    const validation = validatePreferredName(preferredName);
    if (!validation.isValid) {
        res.status(400).json({
            error: 'Invalid preferred name',
            details: validation.errors,
            field: 'preferredName'
        });
        return;
    }
    // Add sanitized name to request for use in handler
    req.body.preferredName = validation.sanitizedName;
    next();
};
exports.validatePreferredNameUpdate = validatePreferredNameUpdate;
//# sourceMappingURL=preferredNameValidation.js.map