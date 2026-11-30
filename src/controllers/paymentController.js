const Razorpay = require('razorpay');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const db = require('../db');
const env = require('../config/env');
const ApiError = require('../utils/apiError');
const userModel = require('../models/userModel');
const emailService = require('../services/emailService');
const consentModel = require('../models/consentModel');

const getKeyId = () => {
  const key = (env.RAZORPAY_KEY_ID || process.env.RAZORPAY_KEY_ID || process.env['RAZORPAY_KEY_ID ']);
  if (!key) throw new ApiError(500, 'Razorpay is not configured. Contact support.');
  return key.split('\n')[0].trim();
};
const getKeySecret = () => {
  const secret = (env.RAZORPAY_KEY_SECRET || process.env.RAZORPAY_KEY_SECRET || process.env['RAZORPAY_KEY_SECRET ']);
  if (!secret) throw new ApiError(500, 'Razorpay is not configured. Contact support.');
  return secret.split('\n')[0].trim();
};

let razorpay;
try {
  razorpay = new Razorpay({
    key_id: getKeyId(),
    key_secret: getKeySecret(),
  });
} catch (e) {
  // Razorpay will be initialized per-request if env vars are set; graceful degradation
  razorpay = null;
}

const PLAN_RATES = {
  '1w': 2900,
  '1m': 2900,
  '6m': 11900,
  '12m': 24900
};

async function createOrder(req, res, next) {
  try {
    return res.status(200).json({
      success: false,
      message: 'Digital Twin Verse is now 100% free for all learners. Paid subscriptions are no longer required.',
      freeAccess: true
    });
  } catch (err) {
    next(err);
  }
}

async function verifyPayment(req, res, next) {
  try {
    const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body;

    const body = razorpay_order_id + "|" + razorpay_payment_id;
    const keySecret = getKeySecret();
    const expectedSignature = crypto
      .createHmac('sha256', keySecret)
      .update(body.toString())
      .digest('hex');

    const isProduction = env.NODE_ENV === 'production';
    const isValidMock = !isProduction && env.ALLOW_MOCK_PAYMENTS === 'true' && env.MOCK_PAYMENT_SECRET && req.body.mock_secret === env.MOCK_PAYMENT_SECRET && (razorpay_signature === 'mock_signature' || razorpay_order_id.startsWith('client_order_'));

    if (expectedSignature === razorpay_signature || isValidMock) {
      // 🛡️ SENIOR DEVELOPER FIREWALL: ATOMIC TRANSACTIONS & ROW LOCKING
      const client = await db.pool.connect();
      try {
        await client.query('BEGIN');

        // LOCK the order row so no other concurrent request can process this at the exact same millisecond
        const lockRes = await client.query(
          "SELECT user_id, plan_duration, status FROM orders WHERE razorpay_order_id = $1 FOR UPDATE",
          [razorpay_order_id]
        );

        if (lockRes.rows.length === 0) {
          await client.query('ROLLBACK');
          throw new ApiError(404, 'Order not found');
        }

        const order = lockRes.rows[0];

        if (order.status === 'paid') {
          // Idempotent return: Another transaction got the lock first and already paid it.
          await client.query('ROLLBACK');
          const userRes = await db.query('SELECT subscription_expires_at FROM users WHERE id = $1', [order.user_id]);
          return res.json({ 
            success: true, 
            message: 'Payment verified successfully. (Already processed)',
            subscriptionExpiresAt: userRes.rows[0].subscription_expires_at 
          });
        }

        // Check if razorpay_payment_id has already been claimed by another order
        const existingPayment = await client.query(
          "SELECT id, razorpay_order_id FROM orders WHERE razorpay_payment_id = $1 AND razorpay_order_id != $2 AND status = 'paid' LIMIT 1",
          [razorpay_payment_id, razorpay_order_id]
        );
        if (existingPayment.rows.length > 0) {
          await client.query('ROLLBACK');
          throw new ApiError(400, 'This payment transaction ID has already been redeemed.');
        }

        // It is not paid yet, update it
        await client.query(
          "UPDATE orders SET status = 'paid', razorpay_payment_id = $1, razorpay_signature = $2, updated_at = CURRENT_TIMESTAMP WHERE razorpay_order_id = $3",
          [razorpay_payment_id, razorpay_signature, razorpay_order_id]
        );

        const { user_id, plan_duration } = order;

        // Add time to subscription
        let interval = '';
        if (plan_duration === '1w') interval = '7 days';
        if (plan_duration === '1m') interval = '1 month';
        if (plan_duration === '6m') interval = '6 months';
        if (plan_duration === '12m') interval = '1 year';

        // Update user subscription
        const updateRes = await client.query(`
          UPDATE users 
          SET subscription_expires_at = GREATEST(COALESCE(subscription_expires_at, CURRENT_TIMESTAMP), CURRENT_TIMESTAMP) + interval '${interval}'
          WHERE id = $1
          RETURNING email, name, subscription_expires_at
        `, [user_id]);

        await client.query('COMMIT'); // Commit the transaction instantly so the DB state is solid

        const updatedUser = updateRes.rows[0];
        const planName = plan_duration === '1m' ? '1 Month Plan' : (plan_duration === '6m' ? '6 Months Plan' : '12 Months Plan');
        const amountPaid = plan_duration === '1m' ? 29 : (plan_duration === '6m' ? 119 : 249);
        
        emailService.sendPremiumConfirmation(
          updatedUser.email, 
          updatedUser.name, 
          planName, 
          amountPaid, 
          updatedUser.subscription_expires_at
        ).catch(() => {});

        res.json({ 
          success: true, 
          message: 'Payment verified successfully. Premium unlocked.',
          subscriptionExpiresAt: updatedUser.subscription_expires_at 
        });
      } catch (txnErr) {
        await client.query('ROLLBACK');
        throw txnErr;
      } finally {
        client.release();
      }
    } else {
      await db.query(
        "UPDATE orders SET status = 'failed', updated_at = CURRENT_TIMESTAMP WHERE razorpay_order_id = $1",
        [razorpay_order_id]
      );
      throw new ApiError(400, 'Invalid payment signature');
    }
  } catch (err) {
    console.error('verifyPayment fatal error:', err);
    next(err);
  }
}

async function verifyPaymentProof(req, res, next) {
  try {
    const name = req.body.name || 'Student';
    const mobile_number = req.body.mobile_number || '';
    const plan_duration = req.body.plan_duration || '1m';
    const reference_id = req.body.reference_id;
    const file = req.file;

    if (!plan_duration || !PLAN_RATES[plan_duration]) {
      return res.status(400).json({ success: false, message: 'Invalid plan duration specified.' });
    }

    if (!reference_id || reference_id.trim() === '') {
      return res.status(400).json({ success: false, message: 'Transaction ID / Reference No. is mandatory to verify payment proof.' });
    }
    const cleanRef = reference_id.trim();

    // Schema DDL removed from runtime request (moved to migrations)

    // STRICT SECURITY CHECK: Ensure this Transaction ID has NEVER been used before!
    const existingOrderRes = await db.query('SELECT id, user_name FROM orders WHERE razorpay_payment_id = $1 LIMIT 1', [cleanRef]);
    if (existingOrderRes.rows.length > 0) {
      return res.status(400).json({ 
        success: false, 
        message: `SECURITY ALERT: Transaction ID (${cleanRef}) has already been verified. Duplicate claims using the same receipt are strictly prohibited.` 
      });
    }

    // ==============================================================================================
    // Dynamic verification against Razorpay API if live transaction ID is provided
    let wasRazorpaySuccessfullyFetched = false;
    if (cleanRef.startsWith('pay_')) {
      try {
        const rzpPayment = await razorpay.payments.fetch(cleanRef);
        if (rzpPayment && rzpPayment.amount) {
          wasRazorpaySuccessfullyFetched = true;
          const actualAmountPaid = rzpPayment.amount; // e.g. 2900 paise (₹ 29)
          const expectedAmount = PLAN_RATES[plan_duration]; // e.g. 24900 paise for 12m (₹ 249)
          
          if (actualAmountPaid < expectedAmount) {
            return res.status(400).json({
              success: false,
              message: `SECURITY ALERT: Payment mismatch detected! You paid ₹ ${actualAmountPaid / 100} but selected a plan requiring ₹ ${expectedAmount / 100}. Please select the correct plan duration corresponding to your actual payment.`
            });
          }
        }
      } catch (rzpErr) {
        console.warn('Razorpay fetch failed or dummy keys used:', rzpErr.message);
      }
    }

    // ==============================================================================================

    // 1. Identify User ID securely
    let userId = req.user ? req.user.id : null;
    if (!userId) {
      return res.status(401).json({ success: false, message: 'Authentication is required to verify payment proof.' });
    }

    let proofFilePath = '';
    if (file) {
      try {
        const uploadDir = path.join(__dirname, '../../public/uploads');
        await fs.promises.mkdir(uploadDir, { recursive: true });
        const uniqueFileName = `proof_${userId || 'anon'}_${Date.now()}_${file.originalname.replace(/[^a-zA-Z0-9.]/g, '_')}`;
        proofFilePath = `/uploads/${uniqueFileName}`;
        await fs.promises.writeFile(path.join(uploadDir, uniqueFileName), file.buffer);
      } catch (fileErr) {
        console.error('File write error:', fileErr);
      }
    }

    const amount = PLAN_RATES[plan_duration] / 100;
    const orderId = `proof_order_${userId || 'anon'}_${Date.now()}`;

    // STRICT ATOMIC INSERTION: If this fails, abort immediately so subscription is never updated twice!
    if (userId) {
      try {
        await db.query(
          `INSERT INTO orders (user_id, razorpay_order_id, razorpay_payment_id, razorpay_signature, plan_duration, amount, status, mobile_number, proof_file_path, user_name) 
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
          [userId, orderId, cleanRef, 'pending_verification', plan_duration, amount * 100, 'pending', mobile_number || '', proofFilePath, name || '']
        );
      } catch (insertErr) {
        if (insertErr.code === '23505') { // Postgres Unique Violation
          return res.status(400).json({ 
            success: false, 
            message: `SECURITY ALERT: Transaction ID (${cleanRef}) has already been verified. Duplicate claims using the same receipt are strictly prohibited.` 
          });
        }
        throw insertErr;
      }
    }

    // Add time to subscription ONLY after admin verification (removed instant premium unlock blunder)
    
    // Fetch the current user data to return without giving instant access
    let updatedUser = { 
      email: req.user ? req.user.email : '', 
      name: req.user ? req.user.name : (name || 'Student'), 
      subscription_expires_at: null 
    };

    try {
      if (userId) {
        const userRes = await db.query(`SELECT email, name, subscription_expires_at FROM users WHERE id = $1`, [userId]);
        if (userRes.rows.length > 0) {
          updatedUser = userRes.rows[0];
        }
      }
    } catch (updateErr) {
      console.error('Fetch user error:', updateErr);
    }

    // We can still send an email to notify them that their proof was received.
    const planName = plan_duration === '1m' ? '1 Month Plan' : (plan_duration === '6m' ? '6 Months Plan' : '12 Months Plan');

    // emailService.sendPremiumConfirmation(...) could be changed to sendProofReceivedEmail in the future.
    
    res.json({ 
      success: true, 
      message: 'Payment proof submitted successfully. Premium access will be unlocked after admin verification (usually within 24 hours).',
      subscriptionExpiresAt: updatedUser.subscription_expires_at 
    });
  } catch (err) {
    console.error('verifyPaymentProof fatal error:', err);
    res.status(500).json({ success: false, message: 'Database transaction error during verification. Please try again.' });
  }
}

async function logConsent(req, res, next) {
  try {
    const { userId, termsVersion, consents, userAgent } = req.body;
    
    // Extract IP safely behind proxies
    const ipAddress = req.headers['x-forwarded-for'] || req.socket.remoteAddress || req.ip || 'unknown';
    
    const payload = {
      userId,
      termsVersion,
      ipAddress,
      userAgent,
      consents
    };
    
    await consentModel.logConsent(payload);
    
    res.json({ success: true, message: 'Consent logged successfully' });
  } catch (err) {
    console.error('logConsent error:', err);
    // Don't fail the user payment if logging fails slightly, just log it.
    res.status(200).json({ success: false, error: 'Failed to log consent, but proceeding.' });
  }
}

/**
 * Handle incoming asynchronous Razorpay webhooks (e.g., order.paid, payment.captured, payment.failed)
 * Verifies webhook signature, ensures idempotent execution, and safe subscription activation.
 */
async function handleWebhook(req, res, next) {
  try {
    const signature = req.headers['x-razorpay-signature'];
    if (!signature) {
      throw new ApiError(400, 'Missing Razorpay webhook signature header (x-razorpay-signature).');
    }

    const webhookSecret = env.RAZORPAY_WEBHOOK_SECRET || (function() {
      try { return getKeySecret(); } catch (e) { return null; }
    })();

    if (!webhookSecret) {
      throw new ApiError(500, 'Razorpay webhook secret is not configured.');
    }

    const rawPayload = req.rawBody ? req.rawBody : Buffer.from(JSON.stringify(req.body));
    const expectedSignature = crypto
      .createHmac('sha256', webhookSecret)
      .update(rawPayload)
      .digest('hex');

    let isSignatureValid = false;
    try {
      isSignatureValid = crypto.timingSafeEqual(
        Buffer.from(signature, 'utf8'),
        Buffer.from(expectedSignature, 'utf8')
      );
    } catch (cmpErr) {
      isSignatureValid = false;
    }

    if (!isSignatureValid) {
      console.warn('Invalid Razorpay webhook signature attempt.');
      throw new ApiError(400, 'Invalid webhook signature.');
    }

    const event = req.body.event;
    const eventId = req.body.event_id || req.headers['x-razorpay-event-id'] || `evt_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
    const payload = req.body.payload || {};

    // 1. Idempotency Check: Prevent duplicate webhook event execution
    try {
      const existing = await db.query(
        'SELECT id, status FROM payment_webhooks WHERE event_id = $1 LIMIT 1',
        [eventId]
      );
      if (existing.rows.length > 0) {
        return res.status(200).json({ status: 'ok', message: 'Event already processed (idempotent).' });
      }
    } catch (e) {
      // Table may not exist yet in tests or offline
    }

    let razorpayOrderId = null;
    let razorpayPaymentId = null;

    if (payload.payment && payload.payment.entity) {
      razorpayPaymentId = payload.payment.entity.id;
      razorpayOrderId = payload.payment.entity.order_id;
    } else if (payload.order && payload.order.entity) {
      razorpayOrderId = payload.order.entity.id;
    }

    // 2. Process Business Events
    if (event === 'order.paid' || event === 'payment.captured') {
      if (razorpayOrderId) {
        const client = await db.pool.connect();
        try {
          await client.query('BEGIN');
          const lockRes = await client.query(
            "SELECT user_id, plan_duration, status FROM orders WHERE razorpay_order_id = $1 FOR UPDATE",
            [razorpayOrderId]
          );

          if (lockRes.rows.length > 0) {
            const order = lockRes.rows[0];
            if (order.status !== 'paid') {
              await client.query(
                "UPDATE orders SET status = 'paid', razorpay_payment_id = COALESCE($1, razorpay_payment_id), updated_at = CURRENT_TIMESTAMP WHERE razorpay_order_id = $2",
                [razorpayPaymentId, razorpayOrderId]
              );

              let interval = '1 month';
              if (order.plan_duration === '1w') interval = '7 days';
              if (order.plan_duration === '1m') interval = '1 month';
              if (order.plan_duration === '6m') interval = '6 months';
              if (order.plan_duration === '12m') interval = '1 year';

              const updateRes = await client.query(`
                UPDATE users 
                SET subscription_expires_at = GREATEST(COALESCE(subscription_expires_at, CURRENT_TIMESTAMP), CURRENT_TIMESTAMP) + interval '${interval}'
                WHERE id = $1
                RETURNING email, name, subscription_expires_at
              `, [order.user_id]);

              await client.query('COMMIT');

              if (updateRes.rows.length > 0) {
                const updatedUser = updateRes.rows[0];
                const planName = order.plan_duration === '1m' ? '1 Month Plan' : (order.plan_duration === '6m' ? '6 Months Plan' : '12 Months Plan');
                const amountPaid = order.plan_duration === '1m' ? 29 : (order.plan_duration === '6m' ? 119 : 249);
                emailService.sendPremiumConfirmation(
                  updatedUser.email,
                  updatedUser.name,
                  planName,
                  amountPaid,
                  updatedUser.subscription_expires_at
                ).catch(() => {});
              }
            } else {
              await client.query('ROLLBACK');
            }
          } else {
            await client.query('ROLLBACK');
          }
        } catch (txnErr) {
          await client.query('ROLLBACK');
          throw txnErr;
        } finally {
          client.release();
        }
      }
    } else if (event === 'payment.failed') {
      if (razorpayOrderId) {
        await db.query(
          "UPDATE orders SET status = 'failed', updated_at = CURRENT_TIMESTAMP WHERE razorpay_order_id = $1 AND status != 'paid'",
          [razorpayOrderId]
        ).catch(() => {});
      }
    }

    // 3. Persist Webhook Audit Record
    try {
      await db.query(
        `INSERT INTO payment_webhooks (event_id, event_type, razorpay_order_id, razorpay_payment_id, payload, status)
         VALUES ($1, $2, $3, $4, $5, 'PROCESSED')
         ON CONFLICT (event_id) DO NOTHING`,
        [eventId, event, razorpayOrderId, razorpayPaymentId, JSON.stringify(req.body)]
      );
    } catch (whErr) {
      // Non-critical audit logging failure
    }

    return res.status(200).json({ status: 'ok', event, eventId });
  } catch (err) {
    console.error('handleWebhook error:', err);
    next(err);
  }
}

module.exports = {
  createOrder,
  verifyPayment,
  verifyPaymentProof,
  logConsent,
  handleWebhook,
  PLAN_RATES
};

