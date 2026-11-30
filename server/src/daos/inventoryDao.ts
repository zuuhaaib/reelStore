import { db } from '../db.ts';

export type InventoryLogRow = { id: number; item_id: number; name: string; change: number; reason: string; created_at: string };

/** All SQL touching inventory_log lives here. Every stock change (admin edit, checkout) should call add(). */
export const inventoryDao = {
  add(itemId: number, change: number, reason: string): void {
    db.prepare('INSERT INTO inventory_log (item_id, change, reason) VALUES (?, ?, ?)').run(itemId, change, reason);
  },

  /** Newest first; optionally for one item. */
  list(itemId?: number): InventoryLogRow[] {
    const sql = `SELECT l.id, l.item_id, i.name, l.change, l.reason, l.created_at
      FROM inventory_log l JOIN item i ON i.id = l.item_id
      ${itemId === undefined ? '' : 'WHERE l.item_id = ?'}
      ORDER BY l.created_at DESC, l.id DESC`;
    return db.prepare(sql).all(...(itemId === undefined ? [] : [itemId])) as InventoryLogRow[];
  },
};
