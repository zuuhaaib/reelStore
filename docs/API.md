# API contract

All endpoints live under `/api`, take and return JSON, and use a session cookie (`sid`) for auth.
Errors always look like `{ "error": "human readable message" }` with a 4xx/5xx status.
Money is **integer cents** everywhere (`priceCents: 3999` = $39.99).

Status legend: ✅ built · ⏳ planned (owner in brackets)

## Shared shapes

```jsonc
// Address
{ "street": "1 Main St", "city": "Toronto", "province": "ON", "country": "Canada", "zip": "M1M 1M1", "phone": "416-555-0100" | null }

// User (what the API returns; never includes the password hash or full card number)
{ "id": 2, "email": "jane@estore.test", "firstName": "Jane", "lastName": "Doe", "role": "customer" | "admin",
  "address": Address | null, "card": { "name": "Jane Doe", "last4": "1111", "expiry": "12/28" } | null }

// CardInput (request bodies only)
{ "name": "Jane Doe", "number": "4111111111111111", "expiry": "12/28" }

// Item
{ "id": 1, "name": "Seven Samurai", "description": "...", "category": "Blu-ray", "brand": "Criterion",
  "model": "Standard", "genre": "Action", "priceCents": 3999, "quantity": 25, "imageUrl": "...", "trailerUrl": null }

// Order
{ "id": 7, "createdAt": "2026-11-30 14:02:11", "totalCents": 7498, "status": "PAID",
  "shipping": Address, "cardLast4": "1111",
  "items": [{ "itemId": 1, "name": "Seven Samurai", "category": "Blu-ray", "model": "Standard", "qty": 2, "priceCents": 3749 }] }
// items[].category / model come from the item, so two editions of the same title can be told apart
```

## Identity ✅ (together)

| Method | Path | Body | Success |
|---|---|---|---|
| POST | `/auth/register` | `{ email, password (8-128), firstName, lastName, address: Address, card?: CardInput \| null }` (card optional; if sent it must be complete) | `201 { user }`, signs in. `409` if email taken |
| POST | `/auth/login` | `{ email, password }` | `200 { user }`. `401` on bad credentials |
| POST | `/auth/logout` | | `204` |
| GET | `/me` | | `200 { user }`. `401` if signed out |

## Profile ✅ [teammate], signed in

| Method | Path | Body | Success |
|---|---|---|---|
| PUT | `/me` | any of `{ firstName, lastName, address, card }` | `200 { user }`. Fields left out are unchanged; email, password and role can't be changed here. `400` if no field given |
| GET | `/me/orders` | | `200 { orders: Order[] }` newest first |

## Catalog ✅ [me], public

`q` searches name, description, format, genre and label (case-insensitive substring). Defaults: `sort=name&dir=asc`.
Unknown `sort`/`dir` values or a repeated parameter give `400`.

| Method | Path | Success |
|---|---|---|
| GET | `/items?category=&brand=&model=&genre=&q=&sort=price\|name&dir=asc\|desc` | `200 { items: Item[] }` |
| GET | `/items/facets` | `200 { categories: string[], brands: string[], models: string[], genres: string[] }` (fills filter dropdowns) |
| GET | `/items/:id` | `200 { item }`. `404` if missing |

## Cart ✅ [me], signed in (guest cart lives in localStorage and is merged on login)

Carts are stored per user, so they survive logout. `qty` is 1-99 and at most the item's stock (`409 "Only 2 of Hereditary left"`);
remove a line with DELETE. Merge adds quantities, caps them at stock, and skips unknown or sold-out items.

| Method | Path | Body | Success |
|---|---|---|---|
| GET | `/cart` | | `200 { lines: [{ item: Item, qty }], totalCents }` |
| PUT | `/cart/:itemId` | `{ qty }` | `200` same as GET. `409` if qty > stock |
| DELETE | `/cart/:itemId` | | `200` same as GET |
| POST | `/cart/merge` | `{ lines: [{ itemId, qty }] }` | `200` same as GET |

## Checkout ✅ [me], signed in

Places an order from the user's cart. Leave out `address` or `card` to use the one saved in the profile; given ones are used for this order only.

| Method | Path | Body | Success |
|---|---|---|---|
| POST | `/checkout` | `{ address?: Address, card?: CardInput }` | `201 { order }`. Stock goes down (logged as "Order #id") and the cart is emptied |

Failures:
- `400`: the cart is empty, a field is invalid, or there's nothing saved to fall back on.
- `409`: stock ran short since the item went in the cart (`"Only 1 of Hereditary left"`), or the same user already has a checkout in progress. Nothing is charged.
- `402 "Credit Card Authorization Failed."`: the payment was declined. No order is made and the cart is kept, so the user can retry.
- `503`: the payment service is down. The cart is kept.

## Admin ✅ [teammate], admin role

Every `/admin/*` route answers `401` when signed out and `403` for customers.

| Method | Path | Body | Success |
|---|---|---|---|
| GET | `/admin/orders?customer=&item=&from=&to=` | | `200 { orders: (Order & { customer: { id, email, name } })[] }` newest first. `customer` matches email or name, `item` matches item name or id, `from`/`to` are `YYYY-MM-DD` (both inclusive) |
| GET | `/admin/users` | | `200 { users: User[] }` |
| GET | `/admin/users/:id` | | `200 { user, orders: Order[] }` |
| PUT | `/admin/users/:id` | same as `PUT /me` | `200 { user }` |
| POST | `/admin/items` | Item without `id` (`imageUrl`, `trailerUrl` optional; no image gets a generated cover) | `201 { item }`. Starting stock is logged as "New item" |
| PUT | `/admin/items/:id` | any Item fields, plus optional `reason` (text for the log, default "Admin edit") | `200 { item }`. A `quantity` change is logged |
| GET | `/admin/inventory-log?item=` | | `200 { entries: [{ itemId, itemName, change, reason, createdAt }] }` newest first; `item` is an item id |

Checkout logs its stock changes as `Order #<id>`.

## Payment service ✅ [teammate] (separate app in `payment/`, not under `/api`)

`POST http://<payment-host>/pay`

```jsonc
// request
{ "amountCents": 7498, "card": { "name": "Jane Doe", "number": "4111111111111111", "expiry": "12/28" } }
// response 200
{ "approved": true, "transactionId": "txn_000042" }
{ "approved": false, "reason": "declined" }   // every 3rd request
{ "approved": false, "reason": "card expired" }
// 400 { error } for a malformed request (bad amount or card fields); those don't count toward "every 3rd"
```

`GET /health` returns `{ "ok": true }`.

The main server reads the URL from `PAYMENT_URL` (default `http://localhost:4000`). Checkout calls it through `server/src/paymentClient.ts`:

```ts
import { charge } from '../paymentClient.ts';
const result = await charge(totalCents, card);   // throws HttpError 503 if the service is down
if (!result.approved) throw new HttpError(402, 'Credit Card Authorization Failed.');
```

To save the order, `orderDao.create({ userId, totalCents, shipping, cardLast4, lines })` inserts the order and its lines in one transaction, and `getOrder(id)` in `services/orderService.ts` returns it in the `Order` shape.
