/**
 * Preferred Name Validation Utility
 * Validates and sanitizes user preferred names for SideKick interactions
 */

export interface PreferredNameValidationResult {
  isValid: boolean;
  sanitizedName?: string;
  errors: string[];
}

/**
 * Validates a preferred name for SideKick usage
 */
export function validatePreferredName(name: string): PreferredNameValidationResult {
  const errors: string[] = [];
  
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

/**
 * Sanitizes a name for safe display
 */
export function sanitizeDisplayName(name: string): string {
  if (!name || typeof name !== 'string') {
    return 'User';
  }
  
  return name.trim().substring(0, 50);
}


import { Request, Response, NextFunction } from 'express';

/**
 * Middleware to validate preferred name updates
 */
export const validatePreferredNameUpdate = (req: Request, res: Response, next: NextFunction): void => {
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

