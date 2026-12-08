import { db } from '../db.ts';
import type { ItemRow } from './itemDao.ts';

/** A cart line: the item's current row plus how many are in the cart. */
export type CartLineRow = ItemRow & { qty: number };

/** All SQL touching cart_item lives here. Carts are stored per user, so they survive logout. */
export const cartDao = {
  list(userId: number): CartLineRow[] {
    return db
      .prepare('SELECT i.*, c.qty FROM cart_item c JOIN item i ON i.id = c.item_id WHERE c.user_id = ? ORDER BY i.name, i.id')
      .all(userId) as CartLineRow[];
  },

  findQty(userId: number, itemId: number): number {
    const row = db.prepare('SELECT qty FROM cart_item WHERE user_id = ? AND item_id = ?').get(userId, itemId) as
      | { qty: number }
      | undefined;
    return row?.qty ?? 0;
  },

  /** Sets the line to exactly qty (adds the line if it isn't there). */
  set(userId: number, itemId: number, qty: number): void {
    db.prepare(
      `INSERT INTO cart_item (user_id, item_id, qty) VALUES (?, ?, ?)
       ON CONFLICT (user_id, item_id) DO UPDATE SET qty = excluded.qty`,
    ).run(userId, itemId, qty);
  },

  remove(userId: number, itemId: number): void {
    db.prepare('DELETE FROM cart_item WHERE user_id = ? AND item_id = ?').run(userId, itemId);
  },

  /** Empties the cart (checkout calls this after a paid order). */
  clear(userId: number): void {
    db.prepare('DELETE FROM cart_item WHERE user_id = ?').run(userId);
  },
};
