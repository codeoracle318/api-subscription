// Authentication types for Firebase Functions

// Subscription tier types - ONLY 3 tiers as per pricing structure
export type SubscriptionTier = 'rookie' | 'pro' | 'champion';
export type SubscriptionPlan = 'monthly' | 'season' | 'lifetime';
export type SubscriptionStatus = 'active' | 'inactive' | 'cancelled' | 'expired';

// Enhanced subscription interface
export interface UserSubscription {
  tier: SubscriptionTier;
  active: boolean;
  plan?: SubscriptionPlan;
  status?: SubscriptionStatus;
  expiresAt?: Date;
  features?: string[];
}

// Enhanced authenticated user interface
export interface AuthenticatedUser {
  uid: string;
  email?: string;
  displayName?: string;
  photoURL?: string;
  emailVerified?: boolean;
  subscription?: UserSubscription;
  preferences?: UserPreferences;
  metadata?: UserMetadata;
}

// User preferences interface
export interface UserPreferences {
  notifications: boolean;
  voiceEnabled: boolean;
  realtimeUpdates: boolean;
  preferredSports?: string[];
  timezone?: string;
}

// User metadata interface
export interface UserMetadata {
  createdAt?: Date;
  lastLoginAt?: Date;
  loginCount?: number;
  source?: 'email' | 'google' | 'facebook' | 'apple';
}

// Extend Express Request interface to include user property
declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
    }
  }
}

// Export for use in other files
export {};

