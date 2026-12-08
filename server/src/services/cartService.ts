import { cartDao } from '../daos/cartDao.ts';
import { itemDao } from '../daos/itemDao.ts';
import { transaction } from '../db.ts';
import { HttpError } from '../httpError.ts';
import { toItem, type Item } from './catalogService.ts';

/** The cart as the API returns it. totalCents is summed from the lines at today's prices. */
export type Cart = { lines: { item: Item; qty: number }[]; totalCents: number };

const MAX_QTY = 99; // per line; stops typos like 1000 from reaching checkout

export function getCart(userId: number): Cart {
  const lines = cartDao.list(userId).map((r) => ({ item: toItem(r), qty: r.qty }));
  return { lines, totalCents: lines.reduce((sum, l) => sum + l.qty * l.item.priceCents, 0) };
}

function itemId(idParam: string): number {
  if (!/^\d{1,9}$/.test(idParam)) throw new HttpError(404, 'Item not found');
  return Number(idParam);
}

/** Sets one line to an exact quantity. Rejects more than is in stock, so the cart can't promise what the store doesn't have. */
export function setQty(userId: number, idParam: string, body: any): Cart {
  const id = itemId(idParam);
  const qty = body?.qty;
  if (!Number.isInteger(qty) || qty < 1 || qty > MAX_QTY) {
    throw new HttpError(400, `qty must be a whole number from 1 to ${MAX_QTY} (remove the item to drop it)`);
  }
  const item = itemDao.findById(id);
  if (!item) throw new HttpError(404, 'Item not found');
  if (item.quantity === 0) throw new HttpError(409, `${item.name} is sold out`);
  if (qty > item.quantity) throw new HttpError(409, `Only ${item.quantity} of ${item.name} left`);
  cartDao.set(userId, id, qty);
  return getCart(userId);
}

export function removeLine(userId: number, idParam: string): Cart {
  cartDao.remove(userId, itemId(idParam));
  return getCart(userId);
}

/**
 * Folds a guest cart (kept in the browser before login) into the account's cart.
 * Quantities add up, capped at what's in stock; unknown or sold-out items are skipped
 * rather than failing the whole login.
 */
export function merge(userId: number, body: any): Cart {
  const lines = body?.lines;
  if (!Array.isArray(lines) || lines.length > 100) throw new HttpError(400, 'lines must be a list of { itemId, qty }');
  for (const l of lines) {
    if (!Number.isInteger(l?.itemId) || !Number.isInteger(l?.qty) || l.qty < 1) {
      throw new HttpError(400, 'Each line needs a whole-number itemId and qty of 1 or more');
    }
  }
  transaction(() => {
    for (const l of lines) {
      const item = itemDao.findById(l.itemId);
      if (!item || item.quantity === 0) continue;
      const qty = Math.min(cartDao.findQty(userId, l.itemId) + l.qty, item.quantity, MAX_QTY);
      cartDao.set(userId, l.itemId, qty);
    }
  });
  return getCart(userId);
}
