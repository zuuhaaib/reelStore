import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import type { Server } from 'node:http';
import { createPaymentApp } from '../src/app.ts';

let server: Server;
let base: string;
before(async () => {
  server = createPaymentApp().listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://localhost:${(server.address() as { port: number }).port}`;
});
after(() => server.close());

async function pay(body: unknown) {
  const res = await fetch(base + '/pay', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  return { status: res.status, body: await res.json() };
}

const card = { name: 'Jane Doe', number: '4111 1111 1111 1111', expiry: '12/99' };

test('bad requests get a 400 and do not count as attempts', async () => {
  for (const bad of [
    {},
    { amountCents: 0, card },
    { amountCents: 10.5, card },
    { amountCents: 100 },
    { amountCents: 100, card: { ...card, number: '12' } },
    { amountCents: 100, card: { ...card, expiry: '13/30' } },
    { amountCents: 100, card: { ...card, name: '' } },
  ]) {
    const r = await pay(bad);
    assert.equal(r.status, 400, JSON.stringify(bad));
    assert.equal(typeof r.body.error, 'string');
  }
});

test('every 3rd payment is declined; the others are approved with a transaction id', async () => {
  const results = [];
  for (let i = 0; i < 6; i++) results.push((await pay({ amountCents: 7498, card })).body);
  assert.deepEqual(results.map((r) => r.approved), [true, true, false, true, true, false]);
  assert.deepEqual(results[2], { approved: false, reason: 'declined' });
  assert.match(results[0].transactionId, /^txn_\d{6}$/);
  assert.notEqual(results[0].transactionId, results[1].transactionId);
});

test('an expired card is declined', async () => {
  const r = await pay({ amountCents: 100, card: { ...card, expiry: '01/20' } });
  assert.deepEqual(r.body, { approved: false, reason: 'card expired' });
});

test('health check and unknown routes', async () => {
  assert.deepEqual(await (await fetch(base + '/health')).json(), { ok: true });
  assert.equal((await fetch(base + '/nope')).status, 404);
});
