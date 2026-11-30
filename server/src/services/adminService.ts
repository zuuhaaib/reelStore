import { inventoryDao } from '../daos/inventoryDao.ts';
import { itemDao, type NewItem } from '../daos/itemDao.ts';
import { userDao } from '../daos/userDao.ts';
import { HttpError } from '../httpError.ts';
import { coverUrl } from '../seed.ts';
import { toPublicUser, type PublicUser } from './authService.ts';
import { toItem, type Item } from './catalogService.ts';
import { ordersForUser, searchOrders, type AdminOrder, type Order } from './orderService.ts';
import { parseChanges } from './profileService.ts';

// ---- input helpers ----

/** One optional query param; repeated params arrive as arrays and are rejected. */
function param(query: Record<string, unknown>, name: string): string | undefined {
  const v = query[name];
  if (v === undefined || v === '') return undefined;
  if (typeof v !== 'string') throw new HttpError(400, `${name} must be a single value`);
  if (v.length > 100) throw new HttpError(400, `${name} is too long`);
  return v.trim() || undefined;
}

function dateParam(query: Record<string, unknown>, name: string): string | undefined {
  const v = param(query, name);
  if (v !== undefined && !/^\d{4}-\d{2}-\d{2}$/.test(v)) throw new HttpError(400, `${name} must be a date like 2026-11-30`);
  return v;
}

function id(idParam: string, what: string): number {
  if (!/^\d{1,9}$/.test(idParam)) throw new HttpError(404, `${what} not found`);
  return Number(idParam);
}

const TEXT_LIMITS = { name: 200, description: 2000, category: 60, brand: 60, model: 60, genre: 60 } as const;

function text(body: any, field: keyof typeof TEXT_LIMITS): string {
  const v = body[field];
  if (typeof v !== 'string' || !v.trim()) throw new HttpError(400, `${field} is required`);
  if (v.length > TEXT_LIMITS[field]) throw new HttpError(400, `${field} must be at most ${TEXT_LIMITS[field]} characters`);
  return v.trim();
}

function count(body: any, field: 'priceCents' | 'quantity'): number {
  const v = body[field];
  if (!Number.isInteger(v) || v < 0 || v > 100_000_000) throw new HttpError(400, `${field} must be a whole number, 0 or more`);
  return v;
}

/** null/"" clears the link; anything else must be an http(s) URL (blocks javascript: links). */
function url(body: any, field: 'imageUrl' | 'trailerUrl'): string | null {
  const v = body[field];
  if (v === null || v === '') return null;
  if (typeof v !== 'string' || v.length > 500 || !/^https?:\/\/\S+$/i.test(v.trim())) {
    throw new HttpError(400, `${field} must be an http(s) link`);
  }
  return v.trim();
}

/** Reads item fields. When partial, only the fields present are read (for edits). */
function itemFields(body: any, partial: boolean): Partial<NewItem> {
  if (typeof body !== 'object' || body === null) throw new HttpError(400, 'Item fields are required');
  const out: Partial<NewItem> = {};
  for (const f of Object.keys(TEXT_LIMITS) as (keyof typeof TEXT_LIMITS)[]) {
    if (!partial || body[f] !== undefined) out[f] = text(body, f);
  }
  for (const f of ['priceCents', 'quantity'] as const) {
    if (!partial || body[f] !== undefined) out[f] = count(body, f);
  }
  for (const f of ['imageUrl', 'trailerUrl'] as const) {
    if (body[f] !== undefined) out[f] = url(body, f);
  }
  return out;
}

// ---- sales ----

export function listOrders(query: Record<string, unknown>): AdminOrder[] {
  return searchOrders({
    customer: param(query, 'customer'),
    item: param(query, 'item'),
    from: dateParam(query, 'from'),
    to: dateParam(query, 'to'),
  });
}

// ---- customers ----

export function listUsers(): PublicUser[] {
  return userDao.list().map(toPublicUser);
}

export function getUser(idParam: string): { user: PublicUser; orders: Order[] } {
  const row = userDao.findById(id(idParam, 'User'));
  if (!row) throw new HttpError(404, 'User not found');
  return { user: toPublicUser(row), orders: ordersForUser(row.id) };
}

export function updateUser(idParam: string, body: unknown): PublicUser {
  const userId = id(idParam, 'User');
  if (!userDao.findById(userId)) throw new HttpError(404, 'User not found');
  userDao.update(userId, parseChanges(body));
  return toPublicUser(userDao.findById(userId)!);
}

// ---- inventory ----

export function createItem(body: unknown): Item {
  const f = itemFields(body, false) as NewItem;
  f.imageUrl ??= coverUrl(f.name); // no picture given: generated cover with the title
  f.trailerUrl ??= null;
  return toItem(itemDao.findById(itemDao.create(f))!);
}

export function updateItem(idParam: string, body: any): Item {
  const itemId = id(idParam, 'Item');
  const before = itemDao.findById(itemId);
  if (!before) throw new HttpError(404, 'Item not found');
  const changes = itemFields(body, true);
  if (Object.keys(changes).length === 0) throw new HttpError(400, 'Nothing to update');
  if (changes.imageUrl === null) changes.imageUrl = coverUrl(changes.name ?? before.name);
  let reason = 'Admin edit';
  if (body.reason !== undefined) {
    if (typeof body.reason !== 'string' || body.reason.length > 100) throw new HttpError(400, 'reason must be text (100 characters max)');
    reason = body.reason.trim() || reason;
  }
  itemDao.update(itemId, changes, reason);
  return toItem(itemDao.findById(itemId)!);
}

export function inventoryLog(query: Record<string, unknown>) {
  const item = param(query, 'item');
  if (item !== undefined && !/^\d{1,9}$/.test(item)) throw new HttpError(400, 'item must be an item id');
  return inventoryDao.list(item === undefined ? undefined : Number(item)).map((r) => ({
    itemId: r.item_id,
    itemName: r.name,
    change: r.change,
    reason: r.reason,
    createdAt: r.created_at,
  }));
}
