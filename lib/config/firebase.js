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
exports.SUBSCRIPTION_TIERS = exports.COLLECTIONS = exports.storage = exports.auth = exports.db = void 0;
const admin = __importStar(require("firebase-admin"));
// Initialize Firebase Admin SDK if not already initialized
if (!admin.apps.length) {
    admin.initializeApp();
}
exports.db = admin.firestore();
exports.auth = admin.auth();
exports.storage = admin.storage();
// Firestore collections
exports.COLLECTIONS = {
    USERS: "users",
    SUBSCRIPTIONS: "subscriptions",
    CONVERSATIONS: "conversations",
    PERSONAS: "personas",
    PLAYER_DATA: "player_data",
    VOICE_CACHE: "voice_cache"
};
// Subscription tiers
exports.SUBSCRIPTION_TIERS = {
    ROOKIE: "rookie",
    PRO: "pro",
    CHAMPION: "champion"
};
//# sourceMappingURL=firebase.js.map