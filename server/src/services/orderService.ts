import { orderDao, type OrderFilter, type OrderRow, type OrderWithCustomerRow } from '../daos/orderDao.ts';
import type { Address } from '../daos/userDao.ts';

/** Order as the API returns it (see Order in docs/API.md). */
export type Order = {
  id: number;
  createdAt: string;
  totalCents: number;
  status: string;
  shipping: Address;
  cardLast4: string;
  items: { itemId: number; name: string; category: string; model: string; qty: number; priceCents: number }[];
};

export type AdminOrder = Order & { customer: { id: number; email: string; name: string } };

/** Turns order rows into API orders, loading every order's lines in one query. */
function toOrders<R extends OrderRow>(rows: R[]): (Order & { row: R })[] {
  const lines = orderDao.linesFor(rows.map((r) => r.id));
  return rows.map((r) => ({
    id: r.id,
    createdAt: r.created_at,
    totalCents: r.total_cents,
    status: r.status,
    shipping: {
      street: r.ship_street,
      city: r.ship_city,
      province: r.ship_province,
      country: r.ship_country,
      zip: r.ship_zip,
      phone: r.ship_phone,
    },
    cardLast4: r.card_last4,
    items: lines
      .filter((l) => l.po_id === r.id)
      .map((l) => ({ itemId: l.item_id, name: l.name, category: l.category, model: l.model, qty: l.qty, priceCents: l.price_cents })),
    row: r,
  }));
}

const strip = <T extends { row: unknown }>({ row: _row, ...rest }: T) => rest;

/** One order by id (checkout can return this after orderDao.create). */
export function getOrder(id: number): Order | undefined {
  const row = orderDao.findById(id);
  return row && strip(toOrders([row])[0]);
}

/** A customer's own order history, newest first. */
export function ordersForUser(userId: number): Order[] {
  return toOrders(orderDao.listByUser(userId)).map(strip);
}

/** Admin sales history with the customer attached. */
export function searchOrders(filter: OrderFilter): AdminOrder[] {
  return toOrders<OrderWithCustomerRow>(orderDao.search(filter)).map(({ row, ...order }) => ({
    ...order,
    customer: { id: row.user_id, email: row.email, name: `${row.first_name} ${row.last_name}` },
  }));
}
