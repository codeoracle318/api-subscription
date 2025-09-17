import { Request, Response, NextFunction } from "express";
import { AuthService } from "../services/auth-service";
import { AuthenticatedUser, SubscriptionTier } from "../types/auth";

// Remove AuthenticatedRequest interface - using Express.Request with global augmentation

/**
 * Middleware to verify Firebase ID token or API token
 */
export const authenticateUser = async (
  req: Request, 
  res: Response, 
  next: NextFunction
): Promise<void> => {
  try {
    const authHeader = req.headers.authorization;
    
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      res.status(401).json({ error: "No authorization token provided" });
      return;
    }

    const token = authHeader.substring(7); // Remove "Bearer " prefix

    try {
      // Try to verify as Firebase ID token first
      const decodedToken = await AuthService.verifyIdToken(token);
      
      // Get user data from Firestore
      const user = await AuthService.getUserByUid(decodedToken.uid);
      if (!user) {
        res.status(401).json({ error: "User not found" });
        return;
      }

      req.user = {
        uid: user.uid,
        email: user.email,
        subscription: {
          tier: user.subscriptionTier as SubscriptionTier,
          active: user.subscriptionStatus === "active"
        }
      };

      next();
    } catch (firebaseError) {
      // If Firebase token verification fails, try API token
      try {
        const decoded = AuthService.verifyApiToken(token);
        req.user = decoded;
        next();
      } catch (apiError) {
        res.status(401).json({ error: "Invalid token" });
        return;
      }
    }
  } catch (error: any) {
    res.status(500).json({ error: "Authentication error" });
    return;
  }
};

/**
 * Middleware to check subscription tier access
 */
export const requireSubscriptionTier = (requiredTiers: SubscriptionTier[]) => {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ error: "Authentication required" });
      return;
    }

    const userTier = req.user.subscription?.tier || 'rookie';
    if (!requiredTiers.includes(userTier)) {
      res.status(403).json({ 
        error: "Insufficient subscription tier",
        required: requiredTiers,
        current: userTier
      });
      return;
    }

    next();
  };
};

/**
 * Middleware to check if subscription is active
 */
export const requireActiveSubscription = (
  req: Request, 
  res: Response, 
  next: NextFunction
): void => {
  if (!req.user) {
    res.status(401).json({ error: "Authentication required" });
    return;
  }

  const isActive = req.user.subscription?.active || false;
  if (!isActive) {
    res.status(403).json({ 
      error: "Active subscription required",
      status: req.user.subscription?.active ? "active" : "inactive"
    });
    return;
  }

  next();
};

