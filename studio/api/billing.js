// Optional Stripe Checkout support. Card details stay on Stripe's hosted page.
import { createHmac, timingSafeEqual } from 'node:crypto';
import { ApiError } from './errors.js';
import { pool } from './db/postgres.js';

export function verifyStripeSignature(raw, signature, secret, now = Date.now()) {
  if (!Buffer.isBuffer(raw) || !signature || !secret) return false;
  const parts = signature.split(',').map(s => s.split('='));
  const timestamp = parts.find(([k]) => k === 't')?.[1];
  if (!/^\d+$/.test(timestamp || '') || Math.abs(now / 1000 - Number(timestamp)) > 300) return false;
  const expected = createHmac('sha256', secret).update(timestamp + '.').update(raw).digest();
  return parts.filter(([k]) => k === 'v1').some(([, value]) => {
    if (!/^[a-f0-9]{64}$/i.test(value || '')) return false;
    return timingSafeEqual(expected, Buffer.from(value, 'hex'));
  });
}

export async function createCheckout(ownerId) {
  const { STRIPE_SECRET_KEY, STRIPE_PRICE_ID, STRIPE_WEBHOOK_SECRET, CLIENT_ORIGIN } = process.env;
  if (!STRIPE_SECRET_KEY || !STRIPE_PRICE_ID || !STRIPE_WEBHOOK_SECRET || !CLIENT_ORIGIN || process.env.AUTH_REQUIRED !== 'true') {
    throw new ApiError(503, 'BILLING_DISABLED', 'Checkout requires authentication and Stripe configuration.');
  }
  const origin = checkoutOrigin(CLIENT_ORIGIN);
  const body = new URLSearchParams({
    mode: 'payment', 'line_items[0][price]': STRIPE_PRICE_ID, 'line_items[0][quantity]': '1',
    success_url: origin + '/architecture?checkout=success', cancel_url: origin + '/architecture?checkout=cancel',
    'metadata[ownerId]': ownerId
  });
  const response = await fetch('https://api.stripe.com/v1/checkout/sessions', {
    method: 'POST', headers: { Authorization: 'Bearer ' + STRIPE_SECRET_KEY, 'Content-Type': 'application/x-www-form-urlencoded' },
    body, signal: AbortSignal.timeout(15000)
  });
  const session = await response.json();
  if (!response.ok || !session.id || !session.url) throw new ApiError(502, 'CHECKOUT_FAILED', 'Stripe could not create a checkout session.');
  await pool.query('INSERT INTO studio_checkouts (session_id, owner_id) VALUES ($1, $2)', [session.id, ownerId]);
  return { url: session.url };
}

export async function stripeWebhook(req, res, next) {
  try {
    if (!verifyStripeSignature(req.body, req.get('stripe-signature'), process.env.STRIPE_WEBHOOK_SECRET)) {
      throw new ApiError(400, 'INVALID_SIGNATURE', 'Invalid webhook signature.');
    }
    let event;
    try { event = JSON.parse(req.body.toString('utf8')); } catch { throw new ApiError(400, 'INVALID_EVENT', 'Invalid webhook payload.'); }
    if (['checkout.session.completed', 'checkout.session.async_payment_succeeded'].includes(event.type)) {
      const session = event.data?.object;
      if (session?.payment_status === 'paid' && session.id && session.metadata?.ownerId) {
        await pool.query("UPDATE studio_checkouts SET status = 'paid', paid_at = COALESCE(paid_at, NOW()) WHERE session_id = $1 AND owner_id = $2", [session.id, session.metadata.ownerId]);
      }
    }
    res.json({ received: true });
  } catch (error) { next(error); }
}

function checkoutOrigin(value) { return new URL(value).origin; }
