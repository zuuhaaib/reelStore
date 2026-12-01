import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import type { Server } from 'node:http';
import { createPaymentApp } from '../../payment/src/app.ts';
import { charge } from '../src/paymentClient.ts';
import { HttpError } from '../src/httpError.ts';

// The real payment app on a random port, so this checks both sides of the contract together.
let server: Server;
before(async () => {
  server = createPaymentApp().listen(0);
  await new Promise((r) => server.once('listening', r));
  process.env.PAYMENT_URL = `http://localhost:${(server.address() as { port: number }).port}/`;
});
after(() => server.close());

const card = { name: 'Jane Doe', number: '4111111111111111', expiry: '12/99' };

test('charge returns approved / declined from the payment service', async () => {
  const results = [await charge(7498, card), await charge(7498, card), await charge(7498, card)];
  assert.deepEqual(results.map((r) => r.approved), [true, true, false]);
  assert.ok(results[0].approved && results[0].transactionId.startsWith('txn_'));
});

test('charge throws 503 when the service is down', async () => {
  process.env.PAYMENT_URL = 'http://localhost:1'; // nothing listens on port 1
  await assert.rejects(charge(100, card), (e: unknown) => e instanceof HttpError && e.status === 503);
});
