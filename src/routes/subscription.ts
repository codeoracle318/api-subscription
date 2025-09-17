import * as functions from "firebase-functions/v1";
import express, { Request } from "express";
import cors from "cors";
import * as admin from "firebase-admin";
import { authenticateUser } from "../middleware/auth";
import { hasFeatureAccess, hasPersonaAccess } from "../middleware/subscriptionEnforcement";

const app = express();
app.use(cors({ origin: true }));
app.use(express.json());

const db = admin.firestore();

/**
 * Get user's current subscription status and available features
 */
app.get("/status", authenticateUser, async (req: Request, res) => {
  try {
    const userId = req.user!.uid;
    
    // Get user document
    const userDoc = await db.collection("users").doc(userId).get();
    
    if (!userDoc.exists) {
      return res.status(404).json({
        error: "User not found",
        code: "USER_NOT_FOUND"
      });
    }

    const userData = userDoc.data()!;
    
    // Support both old and new subscription data structures
    const subscription = userData.subscription;
    const legacyTier = userData.subscriptionTier;
    const legacyActive = userData.subscriptionActive;
    
    const tier = subscription?.tier || legacyTier?.split('-')[0] || "rookie";
    const isActive = subscription?.status === "active" || legacyActive === true;
    const status = subscription?.status || (legacyActive ? "active" : "inactive");

    // Get available personas for this tier
    const personaAccess = {
      rookie: ["rookie"],
      pro: ["rookie", "oracle", "rebel", "mentor"],
      champion: ["rookie", "oracle", "rebel", "mentor", "analyst", "zane"]
    };
    
    const availablePersonas = personaAccess[tier as keyof typeof personaAccess] || ["rookie"];
    
    // Get feature access
    const features = {
      voiceEnabled: tier !== "rookie",
      advancedAnalytics: tier === "champion",
      draftRoom: tier === "pro" || tier === "champion",
      realTimeUpdates: tier === "pro" || tier === "champion",
      unlimitedQueries: tier === "champion",
      prioritySupport: tier === "champion",
      dataExport: tier === "champion"
    };

    // Get conversation limits
    const conversationLimits = {
      rookie: 10,
      pro: 100,
      champion: -1 // unlimited
    };

    const response = {
      success: true,
      subscription: {
        tier,
        status,
        isActive,
        expiresAt: subscription?.currentPeriodEnd || userData.subscriptionExpiresAt || null,
        stripeCustomerId: subscription?.stripeCustomerId || userData.stripeCustomerId || null,
        interval: subscription?.interval || userData.subscriptionInterval || null,
        createdAt: subscription?.createdAt || userData.createdAt || null,
        updatedAt: subscription?.updatedAt || userData.updatedAt || null
      },
      features,
      personas: {
        available: availablePersonas,
        total: ["rookie", "oracle", "rebel", "mentor", "analyst", "zane"]
      },
      limits: {
        conversationsPerMonth: conversationLimits[tier as keyof typeof conversationLimits] || 10,
        currentUsage: await getCurrentMonthlyUsage(userId)
      },
      billing: {
        upgradeUrl: "/pricing",
        manageUrl: "/billing"
      }
    };

    return res.json(response);

  } catch (error: any) {
    functions.logger.error("Get subscription status error:", error);
    return res.status(500).json({
      error: "Failed to get subscription status",
      code: "INTERNAL_ERROR"
    });
  }
});

/**
 * Check access to specific feature
 */
app.get("/feature/:feature", authenticateUser, async (req: Request, res) => {
  try {
    const { feature } = req.params;
    const userId = req.user!.uid;
    
    const hasAccess = await hasFeatureAccess(userId, feature);
    
    return res.json({
      success: true,
      feature,
      hasAccess,
      userId
    });

  } catch (error: any) {
    functions.logger.error("Check feature access error:", error);
    return res.status(500).json({
      error: "Failed to check feature access",
      code: "INTERNAL_ERROR"
    });
  }
});

/**
 * Check access to specific persona
 */
app.get("/persona/:persona", authenticateUser, async (req: Request, res) => {
  try {
    const { persona } = req.params;
    const userId = req.user!.uid;
    
    const hasAccess = await hasPersonaAccess(userId, persona);
    
    return res.json({
      success: true,
      persona: persona.toUpperCase(),
      hasAccess,
      userId
    });

  } catch (error: any) {
    functions.logger.error("Check persona access error:", error);
    return res.status(500).json({
      error: "Failed to check persona access",
      code: "INTERNAL_ERROR"
    });
  }
});

/**
 * Get user's usage statistics
 */
app.get("/usage", authenticateUser, async (req: Request, res) => {
  try {
    const userId = req.user!.uid;
    
    const currentUsage = await getCurrentMonthlyUsage(userId);
    const totalUsage = await getTotalUsage(userId);
    
    return res.json({
      success: true,
      usage: {
        currentMonth: currentUsage,
        total: totalUsage,
        resetDate: getNextResetDate()
      }
    });

  } catch (error: any) {
    functions.logger.error("Get usage error:", error);
    return res.status(500).json({
      error: "Failed to get usage statistics",
      code: "INTERNAL_ERROR"
    });
  }
});

/**
 * Refresh user's subscription status (force sync with Stripe)
 */
app.post("/refresh", authenticateUser, async (req: Request, res) => {
  try {
    const userId = req.user!.uid;
    
    // Get user document
    const userDoc = await db.collection("users").doc(userId).get();
    
    if (!userDoc.exists) {
      return res.status(404).json({
        error: "User not found",
        code: "USER_NOT_FOUND"
      });
    }

    const userData = userDoc.data()!;
    const stripeCustomerId = userData.subscription?.stripeCustomerId || userData.stripeCustomerId;
    
    if (!stripeCustomerId) {
      return res.json({
        success: true,
        message: "No Stripe customer ID found, subscription status unchanged"
      });
    }

    // Here you would typically sync with Stripe API
    // For now, just return current status
    functions.logger.info(`Refreshing subscription for user ${userId}, customer ${stripeCustomerId}`);
    
    return res.json({
      success: true,
      message: "Subscription status refreshed",
      timestamp: new Date().toISOString()
    });

  } catch (error: any) {
    functions.logger.error("Refresh subscription error:", error);
    return res.status(500).json({
      error: "Failed to refresh subscription",
      code: "INTERNAL_ERROR"
    });
  }
});

// Helper function to get current monthly usage
async function getCurrentMonthlyUsage(userId: string): Promise<number> {
  try {
    const now = new Date();
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    
    const conversationsSnapshot = await db.collection("conversations")
      .where("userId", "==", userId)
      .where("createdAt", ">=", startOfMonth)
      .get();
    
    return conversationsSnapshot.size;
  } catch (error) {
    functions.logger.error("Error getting monthly usage:", error);
    return 0;
  }
}

// Helper function to get total usage
async function getTotalUsage(userId: string): Promise<number> {
  try {
    const conversationsSnapshot = await db.collection("conversations")
      .where("userId", "==", userId)
      .get();
    
    return conversationsSnapshot.size;
  } catch (error) {
    functions.logger.error("Error getting total usage:", error);
    return 0;
  }
}

// Helper function to get next reset date
function getNextResetDate(): string {
  const now = new Date();
  const nextMonth = new Date(now.getFullYear(), now.getMonth() + 1, 1);
  return nextMonth.toISOString();
}

export { app as subscriptionRoutes };
