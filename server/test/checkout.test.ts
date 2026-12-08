import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import type { Server } from 'node:http';
import { createPaymentApp } from '../../payment/src/app.ts';

process.env.DB_PATH = ':memory:'; // fresh seeded DB per run; must be set before db.ts loads
const { createApp } = await import('../src/app.ts');

// The real payment service on its own port. It declines every 3rd payment, so the order of tests below matters.
let server: Server;
let payment: Server;
let base: string;
before(async () => {
  server = createApp().listen(0);
  payment = createPaymentApp().listen(0);
  await Promise.all([server, payment].map((s) => new Promise((r) => s.once('listening', r))));
  base = `http://localhost:${(server.address() as { port: number }).port}/api`;
  process.env.PAYMENT_URL = `http://localhost:${(payment.address() as { port: number }).port}`;
});
after(() => {
  server.close();
  payment.close();
});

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

let n = 0;
/** A fresh customer (saved address in Toronto, card ending 1111) with an empty cart. */
async function newCustomer() {
  const api = client();
  const r = await api('/auth/register', {
    body: {
      email: `buyer${++n}@example.com`, password: 'password123', firstName: 'Sam', lastName: 'Lee',
      address: { street: '1 Main St', city: 'Toronto', province: 'ON', country: 'Canada', zip: 'M1M 1M1' },
      card: { name: 'Sam Lee', number: '4111111111111111', expiry: '01/99' },
    },
  });
  assert.equal(r.status, 201);
  return api;
}

const admin = async () => {
  const api = client();
  await api('/auth/login', { body: { email: 'admin@estore.test', password: 'admin123' } });
  return api;
};
const stock = async (id: number) => (await client()(`/items/${id}`)).body.item.quantity;

// Seed items: 1 = Seven Samurai Blu-ray ($39.99, 25 in stock), 6 = Hereditary ($24.99, 2 in stock), 9 = Moonlight ($29.99, 20).

test('checkout needs a signed-in user and a non-empty cart', async () => {
  assert.equal((await client()('/checkout', { body: {} })).status, 401);
  const r = await (await newCustomer())('/checkout', { body: {} });
  assert.deepEqual([r.status, r.body.error], [400, 'Your cart is empty']);
});

test('payment 1: paying with the saved address and card places the order, lowers stock and empties the cart', async () => {
  const api = await newCustomer();
  await api('/cart/1', { method: 'PUT', body: { qty: 2 } });
  const r = await api('/checkout', { body: {} });
  assert.equal(r.status, 201);
  const o = r.body.order;
  assert.equal(o.totalCents, 7998);
  assert.equal(o.status, 'PAID');
  assert.equal(o.cardLast4, '1111');
  assert.equal(o.shipping.city, 'Toronto');
  assert.deepEqual(o.items.map((l: any) => [l.itemId, l.qty, l.priceCents]), [[1, 2, 3999]]);

  assert.deepEqual((await api('/cart')).body.lines, []);
  assert.equal(await stock(1), 23);
  assert.deepEqual((await api('/me/orders')).body.orders.map((x: any) => x.id), [o.id]);
  const log = (await (await admin())('/admin/inventory-log?item=1')).body.entries[0];
  assert.deepEqual([log.change, log.reason], [-2, `Order #${o.id}`]);
});

test('payment 2: a new address and card are used for this order only', async () => {
  const api = await newCustomer();
  await api('/cart/9', { method: 'PUT', body: { qty: 1 } });
  const r = await api('/checkout', {
    body: {
      address: { street: '9 Bay St', city: 'Ottawa', province: 'ON', country: 'Canada', zip: 'K1A 0A1' },
      card: { name: 'Sam Lee', number: '5555 5555 5555 4444', expiry: '02/99' },
    },
  });
  assert.equal(r.status, 201);
  assert.deepEqual([r.body.order.shipping.city, r.body.order.cardLast4], ['Ottawa', '4444']);
  const me = (await api('/me')).body.user;
  assert.deepEqual([me.address.city, me.card.last4], ['Toronto', '1111']); // profile unchanged
});

test('payment 3 (declined): no order, stock untouched, cart kept so the user can retry', async () => {
  const api = await newCustomer();
  await api('/cart/1', { method: 'PUT', body: { qty: 1 } });
  const r = await api('/checkout', { body: {} });
  assert.deepEqual([r.status, r.body.error], [402, 'Credit Card Authorization Failed.']);
  assert.equal(await stock(1), 23);
  assert.equal((await api('/cart')).body.lines[0].qty, 1);
  assert.deepEqual((await api('/me/orders')).body.orders, []);

  // payment 4: the retry goes through
  assert.equal((await api('/checkout', { body: {} })).status, 201);
  assert.equal(await stock(1), 22);
});

test('stock that ran out after it went in the cart gives 409 before any charge', async () => {
  const api = await newCustomer();
  await api('/cart/6', { method: 'PUT', body: { qty: 2 } });
  assert.equal((await (await admin())('/admin/items/6', { method: 'PUT', body: { quantity: 1 } })).status, 200);
  const r = await api('/checkout', { body: {} });
  assert.deepEqual([r.status, r.body.error], [409, 'Only 1 of Hereditary left']);
  assert.equal(await stock(6), 1);
});

test('bad card details give 400', async () => {
  const api = await newCustomer();
  await api('/cart/1', { method: 'PUT', body: { qty: 1 } });
  const r = await api('/checkout', { body: { card: { name: 'Sam', number: '12', expiry: '01/99' } } });
  assert.equal(r.status, 400);
});

test('payment service down: 503 and the reserved stock goes back', async () => {
  const api = await newCustomer();
  await api('/cart/1', { method: 'PUT', body: { qty: 3 } });
  const before = await stock(1);
  process.env.PAYMENT_URL = 'http://localhost:1'; // nothing listens on port 1
  assert.equal((await api('/checkout', { body: {} })).status, 503);
  assert.equal(await stock(1), before);
  assert.equal((await api('/cart')).body.lines[0].qty, 3);
});
