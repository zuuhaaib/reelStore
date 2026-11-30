import express, { type NextFunction, type Request, type Response } from 'express';

/**
 * Fake card processor, run as its own app (port 4000) like a real third-party gateway.
 * POST /pay approves every request except each 3rd one, so the "payment denied" path can be demoed.
 * No real money moves and nothing is stored.
 */
export function createPaymentApp() {
  const app = express();
  app.use(express.json({ limit: '10kb' }));

  let attempts = 0; // valid payment attempts so far (per process)
  let lastTxn = 0;

  app.get('/health', (_req, res) => void res.json({ ok: true }));

  app.post('/pay', (req, res) => {
    const problem = check(req.body);
    if (problem) return void res.status(400).json({ error: problem });

    attempts += 1;
    if (attempts % 3 === 0) return void res.json({ approved: false, reason: 'declined' });
    if (expired(req.body.card.expiry)) return void res.json({ approved: false, reason: 'card expired' });

    lastTxn += 1;
    res.json({ approved: true, transactionId: `txn_${String(lastTxn).padStart(6, '0')}` });
  });

  app.use((_req, res) => void res.status(404).json({ error: 'Not found' }));
  app.use((err: any, _req: Request, res: Response, _next: NextFunction) => {
    if (err?.type === 'entity.parse.failed') return void res.status(400).json({ error: 'Malformed JSON' });
    console.error(err);
    res.status(500).json({ error: 'Internal server error' });
  });
  return app;
}

/** Returns what's wrong with a /pay body, or null if it's usable. */
function check(body: any): string | null {
  if (!Number.isInteger(body?.amountCents) || body.amountCents <= 0) return 'amountCents must be a positive whole number';
  const c = body.card;
  if (typeof c !== 'object' || c === null) return 'card is required';
  if (typeof c.name !== 'string' || !c.name.trim()) return 'card.name is required';
  if (typeof c.number !== 'string' || !/^\d{12,19}$/.test(c.number.replace(/[\s-]/g, ''))) return 'card.number must be 12 to 19 digits';
  if (typeof c.expiry !== 'string' || !/^(0[1-9]|1[0-2])\/\d{2}$/.test(c.expiry)) return 'card.expiry must be MM/YY';
  return null;
}

/** A card is good through the last day of its expiry month. */
function expired(expiry: string, now = new Date()): boolean {
  const [mm, yy] = expiry.split('/').map(Number);
  const firstDayAfter = new Date(2000 + yy, mm, 1); // month index mm = the month after expiry
  return now >= firstDayAfter;
}
