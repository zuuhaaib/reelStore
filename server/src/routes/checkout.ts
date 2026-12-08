import { Router } from 'express';
import { requireAuth } from '../middleware/auth.ts';
import { checkout } from '../services/checkoutService.ts';

/** Controller for placing an order from the signed-in user's cart. */
export const checkoutRouter = Router();

checkoutRouter.post('/checkout', requireAuth, async (req, res) => {
  res.status(201).json({ order: await checkout(req.session.userId!, req.body) });
});
