const functions = require('firebase-functions');
const admin = require('firebase-admin');
const stripe = require('stripe')(functions.config().stripe.secret_key);
const cors = require('cors')({ origin: true });

// Initialize Firebase Admin
admin.initializeApp();

// Enhanced diagnostic function to handle multiple Stripe account contexts
const enhancedDiagnostic = async (sessionId) => {
  console.log('=== ENHANCED DIAGNOSTIC START ===');
  console.log('Session ID:', sessionId);
  
  try {
    // Test 1: Platform account access
    console.log('Testing platform account access...');
    const platformSession = await stripe.checkout.sessions.retrieve(sessionId);
    console.log('✅ SUCCESS: Platform account access');
    return { session: platformSession, accountType: 'platform' };
  } catch (platformError) {
    console.log('❌ FAILED: Platform account -', platformError.code);
    
    // Test 2: List and test connected accounts
    try {
      console.log('Testing connected accounts...');
      const accounts = await stripe.accounts.list({limit: 10});
      console.log('Connected accounts found:', accounts.data.length);
      
      for (const account of accounts.data) {
        try {
          console.log(`Testing account: ${account.id}`);
          const connectedSession = await stripe.checkout.sessions.retrieve(sessionId, {}, {
            stripeAccount: account.id
          });
          console.log(`✅ SUCCESS: Found on connected account ${account.id}`);
          return { 
            session: connectedSession, 
            accountType: 'connected', 
            accountId: account.id 
          };
        } catch (connectedError) {
          console.log(`❌ FAILED: Account ${account.id} -`, connectedError.code);
        }
      }
    } catch (accountError) {
      console.log('❌ FAILED: Account listing -', accountError.message);
    }
    
    throw new Error(`Session ${sessionId} not found on any accessible account`);
  }
};

// Generate Pre-Generated Checkout Links with userId metadata
exports.generateCheckoutLinks = functions.https.onRequest(async (req, res) => {
  cors(req, res, async () => {
    try {
      const { userId } = req.body || {};
      console.log('Generating checkout links for userId:', userId);
      
      const links = {};
      const allTiers = [
        // Monthly Options
        { name: 'rookie-monthly', priceId: 'price_1S1yj4Dc1yd4YmsbJchBe7Lc', price: '$7.25', interval: 'month' },
        { name: 'pro-monthly', priceId: 'price_1S1yleDc1yd4YmsbR5uDmnxg', price: '$12.50', interval: 'month' },
        // Season/Lifetime Options
        { name: 'rookie-season', priceId: 'price_1S5L1nDc1yd4YmsbSzEWVC2Q', price: '$21', interval: 'season' },
        { name: 'pro-season', priceId: 'price_1S5KyvDc1yd4Ymsb8zdV1pHK', price: '$36', interval: 'season' },
        { name: 'champion-lifetime', priceId: 'price_1S2RbqDc1yd4YmsbjIO51CqK', price: '$198', interval: 'lifetime' }
      ];

      for (const tier of allTiers) {
        const sessionMetadata = {
          tier: tier.name,
          interval: tier.interval
        };
        
        // Add userId to metadata if provided
        if (userId) {
          sessionMetadata.userId = userId;
        }
        
        const session = await stripe.checkout.sessions.create({
          payment_method_types: ['card'],
          line_items: [{ price: tier.priceId, quantity: 1 }],
          mode: tier.interval === 'month' ? 'subscription' : 'payment',
          success_url: 'https://sidekickfantasysports--subscription-validation-system-98fzsoyk.web.app/success?session_id={CHECKOUT_SESSION_ID}',
          cancel_url: 'https://sidekickfantasysports--subscription-validation-system-98fzsoyk.web.app/pricing',
          metadata: sessionMetadata
        });
        links[tier.name] = session.url;
      }

      res.json(links);
    } catch (error) {
      console.error('Error generating checkout links:', error);
      res.status(500).json({ error: error.message });
    }
  });
});

// Enhanced Stripe Webhook Implementation with idempotent processing
exports.stripeWebhook = functions.https.onRequest(async (req, res) => {
  const sig = req.headers['stripe-signature'];
  const endpointSecret = functions.config().stripe.webhook_secret;
  let event;

  try {
    // CRITICAL: Use raw body for signature verification
    event = stripe.webhooks.constructEvent(req.rawBody, sig, endpointSecret);
    console.log('✅ Webhook signature verified for event:', event.type);
  } catch (err) {
    console.error('❌ Webhook signature verification failed:', err.message);
    return res.status(400).send(`Webhook Error: ${err.message}`);
  }

  // Handle the event
  switch (event.type) {
    case 'checkout.session.completed':
      await handleSessionCompleted(event.data.object);
      break;
    case 'payment_intent.succeeded':
      await handlePaymentSucceeded(event.data.object);
      break;
    case 'invoice.payment_succeeded':
      await handleInvoicePaymentSucceeded(event.data.object);
      break;
    default:
      console.log(`Unhandled event type ${event.type}`);
  }

  res.json({received: true});
});

// Handle checkout session completion with idempotent processing
const handleSessionCompleted = async (session) => {
  console.log('=== HANDLING SESSION COMPLETED ===');
  console.log('Session ID:', session.id);
  
  const userId = session.metadata?.userId;
  const customerEmail = session.customer_details?.email;
  
  if (!customerEmail) {
    console.error('❌ No customer email in session:', session.id);
    return;
  }

  console.log('Customer email:', customerEmail);
  console.log('User ID from metadata:', userId);

  // Idempotent update using session ID as key
  const paymentDoc = admin.firestore().collection('payments').doc(session.id);
  
  try {
    await admin.firestore().runTransaction(async (transaction) => {
      const doc = await transaction.get(paymentDoc);
      
      if (!doc.exists) {
        console.log('🔄 First time processing this payment');
        
        // First time processing this payment
        transaction.set(paymentDoc, {
          sessionId: session.id,
          userId: userId,
          customerEmail: customerEmail,
          status: 'completed',
          processedAt: admin.firestore.FieldValue.serverTimestamp(),
          amount: session.amount_total,
          currency: session.currency,
          tier: session.metadata?.tier,
          interval: session.metadata?.interval,
          stripeCustomerId: session.customer,
          processedViaWebhook: true
        });
        
        // Find or create user
        let userRecord;
        let userCreated = false;
        
        try {
          if (userId) {
            // Try to get user by UID first
            userRecord = await admin.auth().getUser(userId);
            console.log('✅ Found user by UID:', userId);
          } else {
            // Fall back to email lookup
            userRecord = await admin.auth().getUserByEmail(customerEmail);
            console.log('✅ Found user by email:', customerEmail);
          }
        } catch (authError) {
          if (authError.code === 'auth/user-not-found') {
            console.log('👤 Creating new user...');
            userCreated = true;
            
            userRecord = await admin.auth().createUser({
              email: customerEmail,
              emailVerified: true,
            });
            
            console.log('✅ User created with UID:', userRecord.uid);
          } else {
            throw authError;
          }
        }
        
        // Update user subscription
        const tierName = session.metadata?.tier || 'pro-monthly';
        const interval = session.metadata?.interval || 'month';
        
        // Set custom claims
        await admin.auth().setCustomUserClaims(userRecord.uid, {
          subscriptionTier: tierName,
          subscriptionInterval: interval,
          subscriptionActive: true,
          stripeCustomerId: session.customer,
          lastPaymentSession: session.id,
          subscriptionUpdatedAt: new Date().toISOString()
        });
        
        // Update or create user document
        const userRef = admin.firestore().collection('users').doc(userRecord.uid);
        
        if (userCreated) {
          transaction.set(userRef, {
            email: customerEmail,
            subscriptionTier: tierName,
            subscriptionInterval: interval,
            subscriptionActive: true,
            createdAt: admin.firestore.FieldValue.serverTimestamp(),
            stripeCustomerId: session.customer,
            onboardingComplete: false,
            lastPaymentSession: session.id
          });
        } else {
          transaction.update(userRef, {
            subscriptionTier: tierName,
            subscriptionInterval: interval,
            subscriptionActive: true,
            subscriptionUpdatedAt: admin.firestore.FieldValue.serverTimestamp(),
            lastPaymentSession: session.id
          });
        }
        
        console.log('✅ Session completed processing finished');
      } else {
        console.log('⚠️ Payment already processed, skipping');
      }
    });
  } catch (error) {
    console.error('❌ Error processing session completion:', error);
    throw error;
  }
};

// Handle payment intent succeeded
const handlePaymentSucceeded = async (paymentIntent) => {
  console.log('=== HANDLING PAYMENT SUCCEEDED ===');
  console.log('Payment Intent ID:', paymentIntent.id);
  // Additional payment processing logic if needed
};

// Handle invoice payment succeeded (for subscriptions)
const handleInvoicePaymentSucceeded = async (invoice) => {
  console.log('=== HANDLING INVOICE PAYMENT SUCCEEDED ===');
  console.log('Invoice ID:', invoice.id);
  // Subscription renewal logic if needed
};

// Enhanced verifySession function with comprehensive error handling
exports.verifySession = functions.https.onRequest((req, res) => {
  cors(req, res, async () => {
    try {
      console.log('=== ENHANCED VERIFY SESSION START ===');
      console.log('Timestamp:', new Date().toISOString());
      console.log('Method:', req.method);
      console.log('Query params:', JSON.stringify(req.query, null, 2));
      console.log('Body params:', JSON.stringify(req.body, null, 2));

      // CORS handling
      res.set('Access-Control-Allow-Origin', '*');
      res.set('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
      res.set('Access-Control-Allow-Headers', 'Content-Type');
      
      if (req.method === 'OPTIONS') {
        console.log('✅ CORS preflight request handled');
        return res.status(200).send('');
      }

      // Handle both GET and POST methods
      if (req.method !== 'GET' && req.method !== 'POST') {
        console.error('❌ Invalid method:', req.method);
        return res.status(405).json({ 
          error: 'Method not allowed',
          allowedMethods: ['GET', 'POST'],
          receivedMethod: req.method
        });
      }

      // Extract session ID with multiple fallback methods
      console.log('=== SESSION ID EXTRACTION ===');
      
      const extractionMethods = {
        'query_session_id': req.query.session_id,
        'query_sessionId': req.query.sessionId,
        'body_session_id': req.body?.session_id,
        'body_sessionId': req.body?.sessionId,
        'params_session_id': req.params?.session_id,
        'params_sessionId': req.params?.sessionId,
        'url_parse': req.url.match(/session_id=([^&]+)/)?.[1],
        'originalUrl_parse': req.originalUrl?.match(/session_id=([^&]+)/)?.[1]
      };

      console.log('All extraction methods:', JSON.stringify(extractionMethods, null, 2));

      // Use the first valid Stripe session ID
      const sessionId = Object.values(extractionMethods).find(id => 
        id && 
        typeof id === 'string' && 
        (id.startsWith('cs_') || id.startsWith('cs_live_') || id.startsWith('cs_test_'))
      );

      console.log('Final extracted session_id:', sessionId);

      if (!sessionId) {
        console.error('❌ No valid session_id found');
        return res.status(400).json({
          error: 'No session_id provided',
          debug: {
            method: req.method,
            extractionMethods: extractionMethods,
            query: req.query,
            body: req.body,
            params: req.params,
            url: req.url,
            originalUrl: req.originalUrl
          },
          message: 'session_id parameter is required and must start with cs_'
        });
      }

      console.log('✅ Valid session_id found:', sessionId);

      // Step 1: Enhanced session retrieval with account context handling
      console.log('=== ENHANCED STRIPE SESSION RETRIEVAL ===');
      let session;
      let accountContext = null;
      
      try {
        console.log('Running enhanced diagnostic...');
        const diagnosticResult = await enhancedDiagnostic(sessionId);
        session = diagnosticResult.session;
        accountContext = {
          accountType: diagnosticResult.accountType,
          accountId: diagnosticResult.accountId || null
        };
        
        console.log('✅ Session retrieved successfully');
        console.log('Account context:', accountContext);
        console.log('Session details:', {
          id: session.id,
          status: session.status,
          payment_status: session.payment_status,
          customer_email: session.customer_details?.email,
          amount_total: session.amount_total,
          currency: session.currency,
          metadata: session.metadata,
          created: new Date(session.created * 1000).toISOString()
        });
      } catch (stripeError) {
        console.error('❌ Enhanced diagnostic failed:', stripeError.message);
        return res.status(400).json({
          error: 'Failed to retrieve session from Stripe',
          details: stripeError.message,
          sessionId: sessionId,
          diagnostic: 'Session not found on platform or any connected accounts'
        });
      }

      // Step 2: Check payment status
      console.log('=== PAYMENT STATUS CHECK ===');
      console.log('Payment status:', session.payment_status);
      console.log('Session status:', session.status);

      if (session.payment_status !== 'paid') {
        console.log(`⚠️ Payment not completed. Status: ${session.payment_status}`);
        return res.status(400).json({
          error: 'Payment not completed',
          paymentStatus: session.payment_status,
          sessionStatus: session.status,
          sessionId: sessionId,
          message: 'Payment must be completed before verification',
          accountContext: accountContext
        });
      }

      console.log('✅ Payment status is "paid"');

      // Step 3: Get customer email
      console.log('=== CUSTOMER EMAIL EXTRACTION ===');
      const customerEmail = session.customer_details?.email;
      console.log('Customer email:', customerEmail);

      if (!customerEmail) {
        console.error('❌ No customer email found in session');
        return res.status(400).json({
          error: 'No customer email found in session',
          sessionId: sessionId,
          accountContext: accountContext,
          debug: {
            customer_details: session.customer_details
          }
        });
      }

      console.log('✅ Customer email found:', customerEmail);

      // Step 4: Find or create Firebase user with enhanced metadata
      console.log('=== FIREBASE USER MANAGEMENT ===');
      let userRecord;
      let userCreated = false;
      
      try {
        console.log('Looking up Firebase user by email...');
        userRecord = await admin.auth().getUserByEmail(customerEmail);
        console.log('✅ Found existing Firebase user:', userRecord.uid);
        
        // Update existing user with latest payment info
        const tierName = session.metadata?.tier || 'pro-monthly';
        const interval = session.metadata?.interval || 'month';
        
        console.log('Updating existing user subscription...');
        await admin.auth().setCustomUserClaims(userRecord.uid, {
          subscriptionTier: tierName,
          subscriptionInterval: interval,
          subscriptionActive: true,
          stripeCustomerId: session.customer,
          lastPaymentSession: sessionId,
          subscriptionUpdatedAt: new Date().toISOString(),
          accountContext: accountContext
        });

        // Update or create Firestore document (handles missing documents)
        await admin.firestore().collection('users').doc(userRecord.uid).set({
          email: customerEmail,
          subscriptionTier: tierName,
          subscriptionInterval: interval,
          subscriptionActive: true,
          // Add subscription object that matches lib/subscription.ts expectations
          subscription: {
            status: 'active',
            tier: tierName.split('-')[0], // Extract base tier (pro, champion, etc.)
            priceId: session.metadata?.priceId || null,
            stripeCustomerId: session.customer,
            stripeSessionId: sessionId,
            mode: 'payment',
            paymentStatus: 'paid',
            currentPeriodEnd: null, // For one-time payments
            createdAt: admin.firestore.FieldValue.serverTimestamp(),
            updatedAt: admin.firestore.FieldValue.serverTimestamp()
          },
          lastPaymentSession: sessionId,
          subscriptionUpdatedAt: new Date(),
          accountContext: accountContext,
          // Preserve existing fields if document exists
          createdAt: admin.firestore.FieldValue.serverTimestamp(),
          onboardingComplete: false
        }, { merge: true });

        console.log('✅ Existing user updated');
        
      } catch (authError) {
        if (authError.code === 'auth/user-not-found') {
          console.log('👤 User not found, creating new user...');
          userCreated = true;
          
          try {
            const tierName = session.metadata?.tier || 'pro-monthly';
            const interval = session.metadata?.interval || 'month';
            
            console.log('Creating user with tier:', tierName, 'interval:', interval);
            
            userRecord = await admin.auth().createUser({
              email: customerEmail,
              emailVerified: true,
            });

            console.log('✅ User created with UID:', userRecord.uid);

            // Set custom claims with account context
            console.log('Setting custom claims...');
            await admin.auth().setCustomUserClaims(userRecord.uid, {
              subscriptionTier: tierName,
              subscriptionInterval: interval,
              subscriptionActive: true,
              stripeCustomerId: session.customer,
              subscriptionStart: new Date().toISOString(),
              lastPaymentSession: sessionId,
              accountContext: accountContext
            });

            console.log('✅ Custom claims set');

            // Create user document with account context
            console.log('Creating Firestore document...');
            await admin.firestore().collection('users').doc(userRecord.uid).set({
              email: customerEmail,
              subscriptionTier: tierName,
              subscriptionInterval: interval,
              subscriptionActive: true,
              // Add subscription object that matches lib/subscription.ts expectations
              subscription: {
                status: 'active',
                tier: tierName.split('-')[0], // Extract base tier (pro, champion, etc.)
                priceId: session.metadata?.priceId || null,
                stripeCustomerId: session.customer,
                stripeSessionId: sessionId,
                mode: 'payment',
                paymentStatus: 'paid',
                currentPeriodEnd: null, // For one-time payments
                createdAt: admin.firestore.FieldValue.serverTimestamp(),
                updatedAt: admin.firestore.FieldValue.serverTimestamp()
              },
              createdAt: new Date(),
              stripeCustomerId: session.customer,
              onboardingComplete: false,
              lastPaymentSession: sessionId,
              accountContext: accountContext
            });

            console.log('✅ Firestore document created');
          } catch (createError) {
            console.error('❌ Failed to create user:', createError.message);
            return res.status(500).json({
              error: 'Failed to create user account',
              details: createError.message,
              email: customerEmail,
              accountContext: accountContext
            });
          }
        } else {
          console.error('❌ Firebase Auth error:', authError.message);
          return res.status(500).json({
            error: 'Firebase authentication error',
            details: authError.message,
            accountContext: accountContext
          });
        }
      }

      // Step 5: Create payment record for tracking
      console.log('=== PAYMENT RECORD CREATION ===');
      try {
        const paymentDoc = admin.firestore().collection('payments').doc(sessionId);
        await paymentDoc.set({
          sessionId: sessionId,
          userId: userRecord.uid,
          customerEmail: customerEmail,
          status: 'completed',
          processedAt: admin.firestore.FieldValue.serverTimestamp(),
          amount: session.amount_total,
          currency: session.currency,
          tier: session.metadata?.tier,
          interval: session.metadata?.interval,
          accountContext: accountContext,
          verificationMethod: 'enhanced_diagnostic',
          processedViaDirectCall: true
        }, { merge: true });
        
        console.log('✅ Payment record created');
      } catch (paymentError) {
        console.error('⚠️ Failed to create payment record:', paymentError.message);
        // Don't fail the entire process for this
      }

      // Step 6: Create custom token (optional - don't fail if this doesn't work)
      console.log('=== CUSTOM TOKEN CREATION ===');
      let customToken = null;
      let tokenCreationFailed = false;
      try {
        console.log('Creating custom token for user:', userRecord.uid);
        customToken = await admin.auth().createCustomToken(userRecord.uid);
        console.log('✅ Custom token created successfully');
      } catch (tokenError) {
        console.error('⚠️ Custom token creation failed (continuing anyway):', tokenError.message);
        tokenCreationFailed = true;
        // Don't return error - continue with the process
        // The frontend can handle authentication refresh instead
      }

      // Step 7: Success response with enhanced debugging info
      console.log('=== SUCCESS RESPONSE ===');
      const response = {
        success: true,
        customToken: customToken, // May be null if token creation failed
        tokenCreationFailed: tokenCreationFailed,
        userInfo: {
          email: customerEmail,
          tier: session.metadata?.tier,
          interval: session.metadata?.interval,
          uid: userRecord.uid
        },
        sessionInfo: {
          id: session.id,
          payment_status: session.payment_status,
          amount_total: session.amount_total,
          currency: session.currency
        },
        accountContext: accountContext,
        debug: {
          timestamp: new Date().toISOString(),
          sessionIdExtracted: sessionId,
          extractionMethod: Object.keys(extractionMethods).find(key => extractionMethods[key] === sessionId),
          userCreated: userCreated,
          verificationMethod: 'enhanced_diagnostic',
          customTokenCreated: !tokenCreationFailed
        }
      };

      console.log('🎉 Enhanced verifySession completed successfully for:', customerEmail);
      console.log('Response summary:', {
        success: true,
        userEmail: customerEmail,
        userTier: session.metadata?.tier,
        sessionId: session.id,
        accountType: accountContext.accountType
      });

      return res.status(200).json(response);

    } catch (error) {
      console.error('💥 Unexpected error in enhanced verifySession:', error);
      console.error('Error stack:', error.stack);
      return res.status(500).json({
        error: 'Internal server error',
        details: error.message,
        timestamp: new Date().toISOString()
      });
    }
  });
});

// Manual verification endpoint for admin use
exports.manualVerifyPayment = functions.https.onCall(async (data, context) => {
  // Verify admin access
  if (!context.auth?.token?.admin) {
    throw new functions.https.HttpsError('permission-denied', 'Admin access required');
  }

  const { sessionId, userId } = data;
  
  try {
    console.log('=== MANUAL VERIFICATION START ===');
    console.log('Session ID:', sessionId);
    console.log('User ID:', userId);
    
    // Use enhanced diagnostic to find session
    const result = await enhancedDiagnostic(sessionId);
    
    if (result.session && result.session.payment_status === 'paid') {
      // Manually update user subscription
      await admin.firestore().collection('users').doc(userId).update({
        subscriptionActive: true,
        subscriptionUpdatedAt: admin.firestore.FieldValue.serverTimestamp(),
        lastPaymentSession: sessionId,
        manualVerification: true,
        accountContext: {
          accountType: result.accountType,
          accountId: result.accountId
        }
      });

      console.log('✅ Manual verification completed');
      
      return { 
        success: true, 
        method: 'manual_verification',
        accountType: result.accountType,
        accountId: result.accountId 
      };
    }
    
    throw new Error('Payment not found or not completed');
  } catch (error) {
    console.error('❌ Manual verification failed:', error);
    throw new functions.https.HttpsError('internal', 'Manual verification failed: ' + error.message);
  }
});

// Retroactive payment processing function
exports.processFailedPayments = functions.https.onCall(async (data, context) => {
  // Verify admin access
  if (!context.auth?.token?.admin) {
    throw new functions.https.HttpsError('permission-denied', 'Admin access required');
  }

  console.log('=== STARTING RETROACTIVE PAYMENT PROCESSING ===');
  
  try {
    // Get all sessions from Stripe (last 30 days)
    const thirtyDaysAgo = Math.floor(Date.now() / 1000) - (30 * 24 * 60 * 60);
    
    const sessions = await stripe.checkout.sessions.list({
      limit: 100,
      created: { gte: thirtyDaysAgo },
      payment_status: 'paid'
    });

    const processedSessions = [];
    
    for (const session of sessions.data) {
      if (session.metadata?.userId || session.customer_details?.email) {
        const customerEmail = session.customer_details?.email;
        
        if (customerEmail) {
          // Check if user subscription was updated
          try {
            const userRecord = await admin.auth().getUserByEmail(customerEmail);
            const userDoc = await admin.firestore().collection('users').doc(userRecord.uid).get();
            const userData = userDoc.data();
            
            if (!userData?.subscriptionActive || userData?.lastPaymentSession !== session.id) {
              // Process this payment retroactively
              await handleSessionCompleted(session);
              processedSessions.push({
                sessionId: session.id,
                customerEmail: customerEmail,
                userId: userRecord.uid
              });
              console.log(`✅ Processed retroactive payment for user: ${customerEmail}`);
            }
          } catch (userError) {
            console.log(`⚠️ Could not find user for email: ${customerEmail}`);
          }
        }
      }
    }
    
    return {
      success: true,
      processedCount: processedSessions.length,
      processedSessions: processedSessions
    };
  } catch (error) {
    console.error('❌ Retroactive processing failed:', error);
    throw new functions.https.HttpsError('internal', 'Retroactive processing failed: ' + error.message);
  }
});

