import { cartDao } from '../daos/cartDao.ts';
import { inventoryDao } from '../daos/inventoryDao.ts';
import { itemDao } from '../daos/itemDao.ts';
import { orderDao } from '../daos/orderDao.ts';
import { userDao } from '../daos/userDao.ts';
import { transaction } from '../db.ts';
import { HttpError } from '../httpError.ts';
import { charge } from '../paymentClient.ts';
import * as v from '../validate.ts';
import { getOrder, type Order } from './orderService.ts';

// Users with a checkout waiting on the payment service; a double-click must not charge twice.
const inFlight = new Set<number>();

/**
 * Turns the signed-in user's cart into a paid order.
 * Body: { address?, card? }; whichever is left out comes from the user's profile.
 * Steps: reserve the stock, charge the card, then save the order and empty the cart.
 * Stock is reserved before the (slow) payment call so two shoppers can't both buy the last copy;
 * if the payment fails the reservation is put back and the cart is kept.
 */
export async function checkout(userId: number, body: any): Promise<Order> {
  if (inFlight.has(userId)) throw new HttpError(409, 'Your order is already being placed');
  const user = userDao.findById(userId)!;
  const savedAddress = user.address_id ? userDao.findAddress(user.address_id) : undefined;
  const shipping = body?.address != null ? v.address(body) : savedAddress;
  if (!shipping) throw new HttpError(400, 'Enter a shipping address');
  const card = body?.card != null
    ? v.card(body)
    : user.card_number ? { name: user.card_name!, number: user.card_number, expiry: user.card_expiry! } : undefined;
  if (!card) throw new HttpError(400, 'Enter a credit card');

  const lines = cartDao.list(userId);
  if (lines.length === 0) throw new HttpError(400, 'Your cart is empty');
  const totalCents = lines.reduce((sum, l) => sum + l.qty * l.price_cents, 0);

  transaction(() => {
    for (const l of lines) {
      if (!itemDao.changeStock(l.id, -l.qty)) {
        const left = itemDao.findById(l.id)!.quantity;
        throw new HttpError(409, left === 0 ? `${l.name} is sold out` : `Only ${left} of ${l.name} left`);
      }
    }
  });
  const release = () => transaction(() => lines.forEach((l) => itemDao.changeStock(l.id, l.qty)));

  inFlight.add(userId);
  try {
    let result;
    try {
      result = await charge(totalCents, card);
    } catch (e) {
      release();
      throw e;
    }
    if (!result.approved) {
      release();
      throw new HttpError(402, 'Credit Card Authorization Failed.');
    }
    const orderId = transaction(() => {
      const id = orderDao.create({
        userId,
        totalCents,
        shipping,
        cardLast4: card.number.slice(-4),
        lines: lines.map((l) => ({ itemId: l.id, qty: l.qty, priceCents: l.price_cents })),
      });
      for (const l of lines) inventoryDao.add(l.id, -l.qty, `Order #${id}`);
      cartDao.clear(userId);
      return id;
    });
    return getOrder(orderId)!;
  } finally {
    inFlight.delete(userId);
  }
}
