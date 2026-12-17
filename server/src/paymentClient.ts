import type { Card } from './daos/userDao.ts';
import { HttpError } from './httpError.ts';

const paymentBase = () => (process.env.PAYMENT_URL ?? 'http://localhost:4000').replace(/\/+$/, '');

export type PaymentResult = { approved: true; transactionId: string } | { approved: false; reason: string };

/**
 * Asks the payment service (payment/, a separate app) to charge a card. For checkout to call:
 *   const result = await charge(totalCents, card);
 *   if (!result.approved) throw new HttpError(402, 'Credit Card Authorization Failed.');
 * The service URL comes from PAYMENT_URL (default http://localhost:4000).
 * Throws 503 if the service can't be reached, so checkout fails cleanly instead of hanging.
 */
export async function charge(amountCents: number, card: Card): Promise<PaymentResult> {
  let res: globalThis.Response;
  try {
    res = await fetch(`${paymentBase()}/pay`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ amountCents, card }),
      signal: AbortSignal.timeout(10_000), // generous: a free-tier host may be waking the service up
    });
  } catch {
    throw new HttpError(503, 'The payment service is unavailable. Please try again in a moment.');
  }
  const data: any = await res.json().catch(() => ({}));
  if (!res.ok) throw new HttpError(502, `Payment service error: ${data.error ?? res.status}`);
  return data.approved === true
    ? { approved: true, transactionId: String(data.transactionId) }
    : { approved: false, reason: String(data.reason ?? 'declined') };
}

/**
 * Keep the payment service awake. Free cloud hosts (Render) put a service to sleep after 15 idle minutes
 * and take about a minute to wake it, longer than charge() waits. In production the store pings
 * GET /health when it starts and every 10 minutes after, so the payment service is up whenever the
 * store is. unref() keeps the timer from holding the process open; failed pings are ignored.
 */
if (process.env.NODE_ENV === 'production') {
  const ping = () => fetch(`${paymentBase()}/health`, { signal: AbortSignal.timeout(90_000) }).catch(() => {});
  void ping();
  setInterval(ping, 10 * 60_000).unref();
}
