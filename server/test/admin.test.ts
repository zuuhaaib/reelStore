import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import type { Server } from 'node:http';

process.env.DB_PATH = ':memory:'; // fresh seeded DB per run; must be set before db.ts loads
const { createApp } = await import('../src/app.ts');

let server: Server;
let base: string;
let admin: ReturnType<typeof client>;
before(async () => {
  server = createApp().listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://localhost:${(server.address() as { port: number }).port}/api`;
  admin = await signIn('admin@estore.test', 'admin123');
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

const newItem = {
  name: 'Paprika',
  description: 'A dream detective enters patients\' dreams.',
  category: 'Blu-ray',
  brand: 'Sony',
  model: 'Standard',
  genre: 'Animation',
  priceCents: 2599,
  quantity: 7,
};

test('admin routes: 401 signed out, 403 for customers, other routes unaffected', async () => {
  assert.equal((await client()('/admin/users')).status, 401);
  const jane = await signIn('jane@estore.test', 'password123');
  for (const path of ['/admin/orders', '/admin/users', '/admin/users/1', '/admin/inventory-log']) {
    assert.equal((await jane(path)).status, 403, path);
  }
  assert.equal((await jane('/admin/items', { body: newItem })).status, 403);
  assert.equal((await jane('/admin/items/1', { method: 'PUT', body: { quantity: 0 } })).status, 403);
  // The admin check is scoped to /admin: customers still reach their own routes.
  assert.equal((await jane('/me/orders')).status, 200);
});

test('sales history: all orders with customer, newest first', async () => {
  const { status, body } = await admin('/admin/orders');
  assert.equal(status, 200);
  assert.equal(body.orders.length, 2);
  assert.deepEqual(body.orders[0].customer, { id: 2, email: 'jane@estore.test', name: 'Jane Doe' });
  assert.ok(body.orders[0].createdAt > body.orders[1].createdAt);
  assert.equal(body.orders[1].items.length, 2);
});

test('sales history filters by customer, item and date range', async () => {
  const count = async (q: string) => (await admin(`/admin/orders?${q}`)).body.orders.length;
  assert.equal(await count('customer=jane'), 2);
  assert.equal(await count('customer=JANE%20DOE'), 2);
  assert.equal(await count('customer=nobody'), 0);
  assert.equal(await count('item=samurai'), 1);
  assert.equal(await count('item=3'), 1); // item id
  assert.equal(await count('from=2026-11-01'), 1);
  assert.equal(await count('to=2026-10-02'), 1); // "to" includes that whole day
  assert.equal(await count('from=2026-10-03&to=2026-11-14'), 0);
  assert.equal((await admin('/admin/orders?from=yesterday')).status, 400);
  assert.equal((await admin('/admin/orders?customer=a&customer=b')).status, 400);
});

test('customer list and detail never expose hashes or full card numbers', async () => {
  const list = await admin('/admin/users');
  assert.equal(list.status, 200);
  assert.deepEqual(list.body.users.map((u: any) => u.email).sort(), ['admin@estore.test', 'jane@estore.test']);
  assert.equal(JSON.stringify(list.body).includes('password'), false);
  assert.equal(JSON.stringify(list.body).includes('4111111111111111'), false);

  const detail = await admin('/admin/users/2');
  assert.equal(detail.status, 200);
  assert.equal(detail.body.user.email, 'jane@estore.test');
  assert.equal(detail.body.orders.length, 2);
  assert.equal((await admin('/admin/users/999')).status, 404);
  assert.equal((await admin('/admin/users/abc')).status, 404);
});

test('admin can edit a customer', async () => {
  const r = await admin('/admin/users/2', { method: 'PUT', body: { lastName: 'Smith' } });
  assert.equal(r.status, 200);
  assert.equal(r.body.user.lastName, 'Smith');
  assert.equal((await admin('/admin/users/2', { method: 'PUT', body: {} })).status, 400);
  assert.equal((await admin('/admin/users/999', { method: 'PUT', body: { lastName: 'X' } })).status, 404);
});

test('add an item: shows in the catalog, gets a cover, logs starting stock', async () => {
  const r = await admin('/admin/items', { body: newItem });
  assert.equal(r.status, 201);
  assert.equal(r.body.item.name, 'Paprika');
  assert.match(r.body.item.imageUrl, /^https:\/\//);
  const id = r.body.item.id;
  assert.equal((await client()(`/items/${id}`)).body.item.quantity, 7);
  const log = (await admin(`/admin/inventory-log?item=${id}`)).body.entries;
  assert.deepEqual(log.map((e: any) => [e.itemName, e.change, e.reason]), [['Paprika', 7, 'New item']]);
});

test('bad items are rejected', async () => {
  for (const bad of [
    {},
    { ...newItem, name: '' },
    { ...newItem, priceCents: 25.99 },
    { ...newItem, quantity: -1 },
    { ...newItem, priceCents: '2599' },
    { ...newItem, imageUrl: 'javascript:alert(1)' },
  ]) {
    const r = await admin('/admin/items', { body: bad });
    assert.equal(r.status, 400, JSON.stringify(bad));
    assert.equal(typeof r.body.error, 'string');
  }
});

test('editing stock logs the change with a reason; other edits do not', async () => {
  const before = (await client()('/items/1')).body.item;
  const r = await admin('/admin/items/1', { method: 'PUT', body: { quantity: before.quantity + 5, reason: 'Restock' } });
  assert.equal(r.status, 200);
  assert.equal(r.body.item.quantity, before.quantity + 5);
  await admin('/admin/items/1', { method: 'PUT', body: { quantity: before.quantity + 2 } });
  await admin('/admin/items/1', { method: 'PUT', body: { priceCents: 3499 } });

  const log = (await admin('/admin/inventory-log?item=1')).body.entries;
  assert.deepEqual(log.map((e: any) => [e.change, e.reason]), [[-3, 'Admin edit'], [5, 'Restock']]);
  assert.equal((await client()('/items/1')).body.item.priceCents, 3499);

  assert.equal((await admin('/admin/items/1', { method: 'PUT', body: {} })).status, 400);
  assert.equal((await admin('/admin/items/999', { method: 'PUT', body: { quantity: 1 } })).status, 404);
  assert.equal((await admin('/admin/inventory-log?item=abc')).status, 400);
  assert.ok((await admin('/admin/inventory-log')).body.entries.length >= 3);
});
