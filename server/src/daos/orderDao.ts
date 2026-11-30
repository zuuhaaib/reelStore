import { db, transaction } from '../db.ts';
import type { Address } from './userDao.ts';

export type OrderRow = {
  id: number;
  user_id: number;
  created_at: string;
  total_cents: number;
  status: string;
  ship_street: string;
  ship_city: string;
  ship_province: string;
  ship_country: string;
  ship_zip: string;
  ship_phone: string | null;
  card_last4: string;
};

/** One line of an order, with the item's name and edition joined in. price_cents is the unit price paid. */
export type OrderLineRow = { po_id: number; item_id: number; name: string; category: string; model: string; qty: number; price_cents: number };

/** An order row plus the customer columns the admin sales view needs. */
export type OrderWithCustomerRow = OrderRow & { email: string; first_name: string; last_name: string };

export type NewOrder = {
  userId: number;
  totalCents: number;
  shipping: Address;
  cardLast4: string;
  lines: { itemId: number; qty: number; priceCents: number }[];
};

/** Filters for the admin sales history. Dates are YYYY-MM-DD (inclusive). */
export type OrderFilter = { customer?: string; item?: string; from?: string; to?: string };

const escapeLike = (s: string) => `%${s.replace(/[\\%_]/g, '\\$&')}%`;

/** All SQL touching po / po_item lives here. */
export const orderDao = {
  /** Inserts the order and its lines together; returns the new order id. Checkout calls this. */
  create(o: NewOrder): number {
    return transaction(() => {
      const s = o.shipping;
      const id = Number(
        db
          .prepare(
            `INSERT INTO po (user_id, total_cents, ship_street, ship_city, ship_province, ship_country, ship_zip, ship_phone, card_last4)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          )
          .run(o.userId, o.totalCents, s.street, s.city, s.province, s.country, s.zip, s.phone, o.cardLast4).lastInsertRowid,
      );
      const insertLine = db.prepare('INSERT INTO po_item (po_id, item_id, qty, price_cents) VALUES (?, ?, ?, ?)');
      for (const l of o.lines) insertLine.run(id, l.itemId, l.qty, l.priceCents);
      return id;
    });
  },

  findById(id: number): OrderRow | undefined {
    return db.prepare('SELECT * FROM po WHERE id = ?').get(id) as OrderRow | undefined;
  },

  /** A customer's orders, newest first. */
  listByUser(userId: number): OrderRow[] {
    return db.prepare('SELECT * FROM po WHERE user_id = ? ORDER BY created_at DESC, id DESC').all(userId) as OrderRow[];
  },

  /** Sales history for admins, newest first. customer matches email or name; item matches item name or exact id. */
  search(f: OrderFilter): OrderWithCustomerRow[] {
    const where: string[] = [];
    const params: (string | number)[] = [];
    if (f.customer) {
      const like = escapeLike(f.customer);
      where.push(
        "(u.email LIKE ? ESCAPE '\\' OR (u.first_name || ' ' || u.last_name) LIKE ? ESCAPE '\\')",
      );
      params.push(like, like);
    }
    if (f.item) {
      // An order matches if any of its lines is that item.
      where.push(
        "EXISTS (SELECT 1 FROM po_item pi JOIN item i ON i.id = pi.item_id WHERE pi.po_id = po.id AND (i.name LIKE ? ESCAPE '\\' OR i.id = ?))",
      );
      params.push(escapeLike(f.item), /^\d+$/.test(f.item) ? Number(f.item) : -1);
    }
    // created_at is "YYYY-MM-DD HH:MM:SS" (UTC), so plain string comparison orders it correctly.
    if (f.from) {
      where.push('po.created_at >= ?');
      params.push(f.from);
    }
    if (f.to) {
      where.push("po.created_at < date(?, '+1 day')");
      params.push(f.to);
    }
    const sql =
      `SELECT po.*, u.email, u.first_name, u.last_name FROM po JOIN users u ON u.id = po.user_id` +
      (where.length ? ` WHERE ${where.join(' AND ')}` : '') +
      ' ORDER BY po.created_at DESC, po.id DESC';
    return db.prepare(sql).all(...params) as OrderWithCustomerRow[];
  },

  /** Lines for many orders in one query (avoids one query per order). */
  linesFor(orderIds: number[]): OrderLineRow[] {
    if (orderIds.length === 0) return [];
    const marks = orderIds.map(() => '?').join(', ');
    return db
      .prepare(
        `SELECT pi.po_id, pi.item_id, i.name, i.category, i.model, pi.qty, pi.price_cents
         FROM po_item pi JOIN item i ON i.id = pi.item_id
         WHERE pi.po_id IN (${marks}) ORDER BY pi.po_id, i.name`,
      )
      .all(...orderIds) as OrderLineRow[];
  },
};
