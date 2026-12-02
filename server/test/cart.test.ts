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

async function signIn(email = 'jane@estore.test', password = 'password123') {
  const api = client();
  assert.equal((await api('/auth/login', { body: { email, password } })).status, 200);
  return api;
}

let n = 0;
/** A fresh customer with an empty cart. */
async function newCustomer() {
  const api = client();
  const r = await api('/auth/register', {
    body: {
      email: `shopper${++n}@example.com`, password: 'password123', firstName: 'Sam', lastName: 'Lee',
      address: { street: '1 Main St', city: 'Toronto', province: 'ON', country: 'Canada', zip: 'M1M 1M1' },
      card: { name: 'Sam Lee', number: '4111111111111111', expiry: '01/29' },
    },
  });
  assert.equal(r.status, 201);
  return api;
}

// Seed items used below: 1 = Seven Samurai Blu-ray ($39.99, 25 in stock), 6 = Hereditary ($24.99, 2 in stock).

test('the cart needs a signed-in user', async () => {
  const api = client();
  assert.equal((await api('/cart')).status, 401);
  assert.equal((await api('/cart/1', { method: 'PUT', body: { qty: 1 } })).status, 401);
});

test('set, change and remove lines; the total follows', async () => {
  const api = await newCustomer();
  assert.deepEqual((await api('/cart')).body, { lines: [], totalCents: 0 });

  let r = await api('/cart/1', { method: 'PUT', body: { qty: 2 } });
  assert.equal(r.status, 200);
  assert.equal(r.body.totalCents, 2 * 3999);
  assert.equal(r.body.lines[0].item.name, 'Seven Samurai');

  r = await api('/cart/6', { method: 'PUT', body: { qty: 1 } });
  assert.equal(r.body.lines.length, 2);
  assert.equal(r.body.totalCents, 2 * 3999 + 2499);

  r = await api('/cart/1', { method: 'PUT', body: { qty: 1 } });
  assert.equal(r.body.totalCents, 3999 + 2499);

  r = await api('/cart/1', { method: 'DELETE' });
  assert.deepEqual(r.body.lines.map((l: any) => l.item.id), [6]);
  assert.equal(r.body.totalCents, 2499);
});

test('more than is in stock is rejected with 409 and the cart is unchanged', async () => {
  const api = await newCustomer();
  const r = await api('/cart/6', { method: 'PUT', body: { qty: 3 } });
  assert.equal(r.status, 409);
  assert.equal(r.body.error, 'Only 2 of Hereditary left');
  assert.equal((await api('/cart')).body.lines.length, 0);
});

test('bad quantities and unknown items', async () => {
  const api = await newCustomer();
  for (const qty of [0, -1, 1.5, '2', null, 100]) {
    assert.equal((await api('/cart/1', { method: 'PUT', body: { qty } })).status, 400, String(qty));
  }
  assert.equal((await api('/cart/999', { method: 'PUT', body: { qty: 1 } })).status, 404);
  assert.equal((await api('/cart/abc', { method: 'PUT', body: { qty: 1 } })).status, 404);
});

test('merging a guest cart adds quantities, caps at stock and skips unknown items', async () => {
  const api = await newCustomer();
  await api('/cart/6', { method: 'PUT', body: { qty: 1 } });
  const r = await api('/cart/merge', {
    body: { lines: [{ itemId: 6, qty: 5 }, { itemId: 1, qty: 3 }, { itemId: 999, qty: 1 }] },
  });
  assert.equal(r.status, 200);
  const qty = Object.fromEntries(r.body.lines.map((l: any) => [l.item.id, l.qty]));
  assert.deepEqual(qty, { 1: 3, 6: 2 }); // 1 + 5 Hereditary capped at the 2 in stock
  assert.equal((await api('/cart/merge', { body: { lines: 'nope' } })).status, 400);
  assert.equal((await api('/cart/merge', { body: { lines: [{ itemId: 1, qty: 0 }] } })).status, 400);
});

test('the cart is kept after logout and is private to its owner', async () => {
  let jane = await signIn();
  await jane('/cart/1', { method: 'PUT', body: { qty: 4 } });
  await jane('/auth/logout', { method: 'POST' });

  jane = await signIn();
  assert.deepEqual((await jane('/cart')).body.lines.map((l: any) => [l.item.id, l.qty]), [[1, 4]]);

  const other = await newCustomer();
  assert.equal((await other('/cart')).body.lines.length, 0);
});
