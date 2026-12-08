import { Router } from 'express';
import { requireAuth } from '../middleware/auth.ts';
import * as cartService from '../services/cartService.ts';

/** Controller for the signed-in shopper's cart. Guests keep their cart in the browser and merge it on login. */
export const cartRouter = Router();

cartRouter.use('/cart', requireAuth);

cartRouter.get('/cart', (req, res) => {
  res.json(cartService.getCart(req.session.userId!));
});

// Registered before /cart/:itemId so "merge" is never read as an item id.
cartRouter.post('/cart/merge', (req, res) => {
  res.json(cartService.merge(req.session.userId!, req.body));
});

cartRouter.put('/cart/:itemId', (req, res) => {
  res.json(cartService.setQty(req.session.userId!, req.params.itemId, req.body));
});

cartRouter.delete('/cart/:itemId', (req, res) => {
  res.json(cartService.removeLine(req.session.userId!, req.params.itemId));
});
