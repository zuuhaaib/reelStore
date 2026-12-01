import type { Card } from './daos/userDao.ts';
import { HttpError } from './httpError.ts';

export type PaymentResult = { approved: true; transactionId: string } | { approved: false; reason: string };

/**
 * Asks the payment service (payment/, a separate app) to charge a card. For checkout to call:
 *   const result = await charge(totalCents, card);
 *   if (!result.approved) throw new HttpError(402, 'Credit Card Authorization Failed.');
 * The service URL comes from PAYMENT_URL (default http://localhost:4000).
 * Throws 503 if the service can't be reached, so checkout fails cleanly instead of hanging.
 */
export async function charge(amountCents: number, card: Card): Promise<PaymentResult> {
  const base = (process.env.PAYMENT_URL ?? 'http://localhost:4000').replace(/\/+$/, '');
  let res: globalThis.Response;
  try {
    res = await fetch(`${base}/pay`, {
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
