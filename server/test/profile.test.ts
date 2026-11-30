import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import type { Server } from 'node:http';

process.env.DB_PATH = ':memory:'; // fresh seeded DB per run; must be set before db.ts loads
const { createApp } = await import('../src/app.ts');

let server: Server;
let base: string;
before(async () => {
  server = createApp().listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://localhost:${(server.address() as { port: number }).port}/api`;
});
after(() => server.close());

/** Tiny client that keeps the session cookie between calls. */
function client() {
  let cookie = '';
  return async (path: string, init: { method?: string; body?: unknown } = {}) => {
    const res = await fetch(base + path, {
      method: init.method ?? (init.body ? 'POST' : 'GET'),
      headers: { 'content-type': 'application/json', cookie },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
    });
    const set = res.headers.get('set-cookie');
    if (set) cookie = set.split(';')[0];
    return { status: res.status, body: res.status === 204 ? null : await res.json() };
  };
}

async function signIn(email: string, password: string) {
  const api = client();
  assert.equal((await api('/auth/login', { body: { email, password } })).status, 200);
  return api;
}

const newAddress = { street: '99 Bloor St W', city: 'Toronto', province: 'ON', country: 'Canada', zip: 'M5S 1M8', phone: '' };

test('profile endpoints need a signed-in user', async () => {
  const api = client();
  assert.equal((await api('/me', { method: 'PUT', body: { firstName: 'X' } })).status, 401);
  assert.equal((await api('/me/orders')).status, 401);
});

test('PUT /me changes only the fields sent', async () => {
  const api = await signIn('jane@estore.test', 'password123');
  const r = await api('/me', { method: 'PUT', body: { firstName: '  Janet ' } });
  assert.equal(r.status, 200);
  assert.equal(r.body.user.firstName, 'Janet');
  assert.equal(r.body.user.lastName, 'Doe');
  assert.equal(r.body.user.address.street, '567 Yonge St');
  assert.equal(r.body.user.card.last4, '1111');
  assert.equal((await api('/me')).body.user.firstName, 'Janet');
});

test('PUT /me updates address and card; card stays masked', async () => {
  const api = await signIn('jane@estore.test', 'password123');
  const r = await api('/me', {
    method: 'PUT',
    body: { address: newAddress, card: { name: 'Jane Doe', number: '5500 0000 0000 0004', expiry: '03/30' } },
  });
  assert.equal(r.status, 200);
  assert.deepEqual(r.body.user.address, { ...newAddress, phone: null });
  assert.deepEqual(r.body.user.card, { name: 'Jane Doe', last4: '0004', expiry: '03/30' });
  assert.equal(JSON.stringify(r.body).includes('5500000000000004'), false);
});

test('PUT /me rejects bad or empty input and ignores email/role', async () => {
  const api = await signIn('jane@estore.test', 'password123');
  for (const bad of [{}, { firstName: '' }, { address: { street: 'x' } }, { card: { name: 'J', number: '12', expiry: '01/30' } }, { role: 'admin' }]) {
    const r = await api('/me', { method: 'PUT', body: bad });
    assert.equal(r.status, 400, JSON.stringify(bad));
    assert.equal(typeof r.body.error, 'string');
  }
  const r = await api('/me', { method: 'PUT', body: { lastName: 'Doe', role: 'admin', email: 'x@y.z' } });
  assert.equal(r.body.user.role, 'customer');
  assert.equal(r.body.user.email, 'jane@estore.test');
});

test('GET /me/orders lists only my orders, newest first, with lines and shipping', async () => {
  const jane = await signIn('jane@estore.test', 'password123');
  const { status, body } = await jane('/me/orders');
  assert.equal(status, 200);
  assert.equal(body.orders.length, 2);
  const [newest, older] = body.orders;
  assert.ok(newest.createdAt > older.createdAt);
  assert.equal(newest.totalCents, 6998);
  assert.deepEqual(newest.items, [{ itemId: 3, name: 'In the Mood for Love', category: 'Blu-ray', model: 'Standard', qty: 2, priceCents: 3499 }]);
  assert.equal(older.items.length, 2);
  assert.equal(older.cardLast4, '1111');
  // Order history keeps the address it shipped to, even after the profile address changed (previous test).
  assert.equal(older.shipping.street, '567 Yonge St');

  const admin = await signIn('admin@estore.test', 'admin123');
  assert.deepEqual((await admin('/me/orders')).body.orders, []);
});
