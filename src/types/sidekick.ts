// Sidekick domain types

import { SubscriptionTier } from './auth';

// Sidekick persona types
export type SidekickPersona = 'rookie' | 'mentor' | 'oracle' | 'rebel' | 'analyst';

// Sidekick capabilities
export interface SidekickCapabilities {
  voiceInteraction: boolean;
  realtimeUpdates: boolean;
  advancedAnalytics: boolean;
  draftAssistance: boolean;
  tradeRecommendations: boolean;
  injuryAlerts: boolean;
  weatherAnalysis: boolean;
  lineupOptimization: boolean;
}

// Sidekick configuration
export interface SidekickConfig {
  id: string;
  name: string;
  persona: SidekickPersona;
  description: string;
  capabilities: SidekickCapabilities;
  requiredTier: SubscriptionTier[];
  isActive: boolean;
  version: string;
}

// User's sidekick selection
export interface SidekickSelection {
  id: string;
  userId: string;
  sidekickId: string;
  preferredName: string;
  isActive: boolean;
  selectedAt: Date;
  lastUsedAt?: Date;
  preferences: SidekickPreferences;
  customization?: SidekickCustomization;
}

// Sidekick preferences
export interface SidekickPreferences {
  notifications: boolean;
  voiceEnabled: boolean;
  realtimeUpdates: boolean;
  preferredSports: string[];
  communicationStyle?: 'casual' | 'professional' | 'enthusiastic';
  updateFrequency?: 'immediate' | 'hourly' | 'daily';
}

// Sidekick customization options
export interface SidekickCustomization {
  avatar?: string;
  theme?: string;
  nickname?: string;
  personalityTraits?: string[];
}

// Sidekick selection context for recommendations
export interface SidekickSelectionContext {
  userProfile: any; // Will be typed as AuthenticatedUser
  currentSubscription: any; // Will be typed as UserSubscription
  preferredSports: string[];
  usageHistory: SidekickUsageHistory[];
  currentTime?: Date;
}

// Usage history for analytics
export interface SidekickUsageHistory {
  sidekickId: string;
  usedAt: Date;
  duration: number; // in minutes
  interactionType: 'voice' | 'text' | 'notification';
  satisfaction?: number; // 1-5 rating
}

// Sidekick recommendation
export interface SidekickRecommendation {
  sidekick: SidekickConfig;
  score: number;
  reasons: string[];
  tier: SubscriptionTier;
  isAvailable: boolean;
}

// Sidekick selection request
export interface SidekickSelectionRequest {
  sidekickId: string;
  preferredName?: string;
  preferences: Partial<SidekickPreferences>;
  customization?: Partial<SidekickCustomization>;
}

// Sidekick update request
export interface SidekickUpdateRequest {
  preferredName?: string;
  preferences?: Partial<SidekickPreferences>;
  customization?: Partial<SidekickCustomization>;
}

// Export utility types
export type SidekickSelectionResult = SidekickSelection & {
  sidekick: SidekickConfig;
};

export type SidekickRecommendationList = SidekickRecommendation[];

